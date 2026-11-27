import math
from datetime import datetime, timezone
from typing import Dict, List

from flask import Blueprint, current_app, g, jsonify, request

from models import (
    LearningProgress,
    PaperTradingAccount,
    PaperTradingHolding,
    PaperTradingTransaction,
    Portfolio,
    PortfolioHolding,
    PortfolioTransaction,
    PriceAlert,
    Stock,
    Watchlist,
    WatchlistStock,
    db,
)
from routes.auth import get_current_user, login_required
from services.ai_assistant import ask_stockwise_ai
from services.alert_worker import evaluate_price_alerts
from services.financial_calculators import (
    calculate_brokerage,
    calculate_cagr,
    calculate_capital_gains_tax,
    calculate_lumpsum,
    calculate_sip,
)
from services.learning_content import GLOSSARY, LEARNING_TOPICS
from services.market_data import fetch_batch_quotes, fetch_stock_quote

user_bp = Blueprint("user_features", __name__, url_prefix="/api")


def _recompute_portfolio_holdings(portfolio_id: int):
    """Recompute weighted average cost, quantity, and realised P&L from transaction ledger."""
    PortfolioHolding.query.filter_by(portfolio_id=portfolio_id).delete()
    txs = (
        PortfolioTransaction.query.filter_by(portfolio_id=portfolio_id)
        .order_by(PortfolioTransaction.tx_date.asc(), PortfolioTransaction.id.asc())
        .all()
    )

    state: Dict[int, Dict[str, float]] = {}
    for tx in txs:
        s = state.setdefault(tx.stock_id, {"qty": 0.0, "cost": 0.0, "realised": 0.0})
        charges = float(tx.brokerage or 0) + float(tx.taxes_charges or 0)
        if tx.tx_type.upper() == "BUY":
            s["qty"] += tx.quantity
            s["cost"] += (tx.quantity * tx.price) + charges
        elif tx.tx_type.upper() == "SELL":
            if s["qty"] > 0:
                avg = s["cost"] / s["qty"]
                sell_qty = min(tx.quantity, s["qty"])
                proceeds = (sell_qty * tx.price) - charges
                cost_basis = avg * sell_qty
                s["realised"] += proceeds - cost_basis
                s["qty"] -= sell_qty
                s["cost"] -= cost_basis
                if s["qty"] <= 1e-6:
                    s["qty"] = 0.0
                    s["cost"] = 0.0

    for stock_id, s in state.items():
        avg_price = (s["cost"] / s["qty"]) if s["qty"] > 0 else 0.0
        db.session.add(
            PortfolioHolding(
                portfolio_id=portfolio_id,
                stock_id=stock_id,
                quantity=round(s["qty"], 4),
                avg_buy_price=round(avg_price, 2),
                total_invested=round(s["cost"], 2),
                realised_pnl=round(s["realised"], 2),
            )
        )
    db.session.commit()


# ==================== PORTFOLIO ====================

@user_bp.route("/portfolio", methods=["GET"])
@login_required
def get_portfolio():
    port = Portfolio.query.filter_by(user_id=g.current_user.id).first()
    if not port:
        port = Portfolio(user_id=g.current_user.id, name="Primary Portfolio")
        db.session.add(port)
        db.session.commit()

    holdings = PortfolioHolding.query.filter_by(portfolio_id=port.id).all()
    txs = (
        PortfolioTransaction.query.filter_by(portfolio_id=port.id)
        .order_by(PortfolioTransaction.tx_date.desc(), PortfolioTransaction.id.desc())
        .all()
    )

    stocks = [h.stock for h in holdings if h.stock]
    quotes = fetch_batch_quotes(stocks, exchange="NSE")

    active_holdings = []
    total_invested = 0.0
    current_value = 0.0
    total_realised = 0.0
    sector_alloc: Dict[str, float] = {}

    for h in holdings:
        total_realised += h.realised_pnl or 0.0
        if h.quantity <= 0 or not h.stock:
            continue
        q = quotes.get(h.stock.symbol, {})
        ltp = q.get("price") or h.avg_buy_price
        cur_val = round(h.quantity * ltp, 2)
        unrealised = round(cur_val - h.total_invested, 2)
        ret_pct = round((unrealised / h.total_invested) * 100, 2) if h.total_invested > 0 else 0.0

        total_invested += h.total_invested
        current_value += cur_val
        sec = h.stock.sector or "Other"
        sector_alloc[sec] = sector_alloc.get(sec, 0.0) + cur_val

        active_holdings.append({
            "stock_id": h.stock_id,
            "symbol": h.stock.symbol,
            "name": h.stock.name,
            "sector": sec,
            "cap_category": h.stock.cap_category,
            "quantity": h.quantity,
            "avg_buy_price": h.avg_buy_price,
            "total_invested": round(h.total_invested, 2),
            "current_price": ltp,
            "price_available": q.get("price") is not None,
            "day_pct_change": q.get("pct_change"),
            "current_value": cur_val,
            "unrealised_pnl": unrealised,
            "return_pct": ret_pct,
            "realised_pnl": round(h.realised_pnl or 0.0, 2),
            "data_timestamp": q.get("data_timestamp"),
        })

    for item in active_holdings:
        item["weight_pct"] = round((item["current_value"] / current_value) * 100, 2) if current_value > 0 else 0.0

    sector_list = [
        {
            "sector": sec,
            "value": round(val, 2),
            "pct": round((val / current_value) * 100, 2) if current_value > 0 else 0.0,
        }
        for sec, val in sorted(sector_alloc.items(), key=lambda x: x[1], reverse=True)
    ]

    total_unrealised = round(current_value - total_invested, 2)
    overall_pct = round((total_unrealised / total_invested) * 100, 2) if total_invested > 0 else 0.0

    # Cumulative invested timeline from transactions for portfolio performance chart
    chronological = list(reversed(txs))
    timeline = []
    running_invested = 0.0
    for tx in chronological:
        amt = tx.quantity * tx.price + (tx.brokerage or 0) + (tx.taxes_charges or 0)
        if tx.tx_type == "BUY":
            running_invested += amt
        else:
            running_invested = max(0.0, running_invested - amt)
        timeline.append({"date": tx.tx_date, "invested_capital": round(running_invested, 2)})
    if timeline:
        timeline.append({"date": "Latest", "invested_capital": round(total_invested, 2), "current_value": round(current_value, 2)})

    return jsonify({
        "portfolio": {"id": port.id, "name": port.name, "description": port.description},
        "summary": {
            "total_invested": round(total_invested, 2),
            "current_value": round(current_value, 2),
            "unrealised_pnl": total_unrealised,
            "realised_pnl": round(total_realised, 2),
            "overall_return_pct": overall_pct,
            "holdings_count": len(active_holdings),
        },
        "holdings": active_holdings,
        "sector_allocation": sector_list,
        "performance_timeline": timeline,
        "transactions": [
            {
                "id": t.id,
                "symbol": t.stock.symbol if t.stock else "",
                "name": t.stock.name if t.stock else "",
                "tx_type": t.tx_type,
                "exchange": t.exchange,
                "quantity": t.quantity,
                "price": t.price,
                "brokerage": t.brokerage,
                "taxes_charges": t.taxes_charges,
                "tx_date": t.tx_date,
                "notes": t.notes,
            }
            for t in txs
        ],
    })


@user_bp.route("/portfolio/transactions", methods=["POST"])
@login_required
def add_portfolio_transaction():
    data = request.get_json(silent=True) or {}
    symbol = (data.get("symbol") or "").strip().upper()
    tx_type = (data.get("tx_type") or "BUY").strip().upper()
    exchange = (data.get("exchange") or "NSE").strip().upper()
    tx_date = (data.get("tx_date") or datetime.now().strftime("%Y-%m-%d")).strip()

    try:
        qty = float(data.get("quantity", 0))
        price = float(data.get("price", 0))
        brokerage = float(data.get("brokerage") or 0)
        taxes = float(data.get("taxes_charges") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid numeric values for quantity, price, or charges."}), 400

    if tx_type not in ("BUY", "SELL"):
        return jsonify({"error": "Transaction type must be BUY or SELL."}), 400
    if qty <= 0 or price <= 0:
        return jsonify({"error": "Quantity and price must be positive."}), 400

    stock = Stock.query.filter_by(symbol=symbol).first()
    if not stock:
        return jsonify({"error": f"Stock {symbol} not found in StockWise catalog. Add it in Stock Explorer first."}), 404

    port = Portfolio.query.filter_by(user_id=g.current_user.id).first()
    if not port:
        port = Portfolio(user_id=g.current_user.id, name="Primary Portfolio")
        db.session.add(port)
        db.session.flush()

    if tx_type == "SELL":
        holding = PortfolioHolding.query.filter_by(portfolio_id=port.id, stock_id=stock.id).first()
        avail = holding.quantity if holding else 0.0
        if qty > avail + 1e-6:
            return jsonify({"error": f"Cannot sell {qty} shares of {symbol}; current holding is {avail}."}), 400

    tx = PortfolioTransaction(
        portfolio_id=port.id,
        stock_id=stock.id,
        tx_type=tx_type,
        exchange=exchange,
        quantity=qty,
        price=price,
        brokerage=brokerage,
        taxes_charges=taxes,
        tx_date=tx_date,
        notes=str(data.get("notes") or "")[:250],
    )
    db.session.add(tx)
    db.session.commit()
    _recompute_portfolio_holdings(port.id)
    return jsonify({"message": f"{tx_type} transaction recorded for {symbol}."}), 201


@user_bp.route("/portfolio/transactions/<int:tx_id>", methods=["PUT"])
@login_required
def update_portfolio_transaction(tx_id: int):
    port = Portfolio.query.filter_by(user_id=g.current_user.id).first()
    if not port:
        return jsonify({"error": "Portfolio not found."}), 404
    tx = PortfolioTransaction.query.filter_by(id=tx_id, portfolio_id=port.id).first()
    if not tx:
        return jsonify({"error": "Transaction not found."}), 404

    data = request.get_json(silent=True) or {}
    try:
        if "quantity" in data:
            q = float(data["quantity"])
            if q <= 0:
                return jsonify({"error": "Quantity must be positive."}), 400
            tx.quantity = q
        if "price" in data:
            p = float(data["price"])
            if p <= 0:
                return jsonify({"error": "Price must be positive."}), 400
            tx.price = p
        if "brokerage" in data:
            tx.brokerage = float(data["brokerage"] or 0)
        if "taxes_charges" in data:
            tx.taxes_charges = float(data["taxes_charges"] or 0)
        if "tx_date" in data:
            tx.tx_date = str(data["tx_date"])[:20]
        if "tx_type" in data and str(data["tx_type"]).upper() in ("BUY", "SELL"):
            tx.tx_type = str(data["tx_type"]).upper()
        if "notes" in data:
            tx.notes = str(data["notes"])[:250]
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid numeric values."}), 400

    db.session.commit()
    _recompute_portfolio_holdings(port.id)
    return jsonify({"message": "Transaction updated."})


@user_bp.route("/portfolio/transactions/<int:tx_id>", methods=["DELETE"])
@login_required
def delete_portfolio_transaction(tx_id: int):
    port = Portfolio.query.filter_by(user_id=g.current_user.id).first()
    if not port:
        return jsonify({"error": "Portfolio not found."}), 404
    tx = PortfolioTransaction.query.filter_by(id=tx_id, portfolio_id=port.id).first()
    if not tx:
        return jsonify({"error": "Transaction not found."}), 404
    db.session.delete(tx)
    db.session.commit()
    _recompute_portfolio_holdings(port.id)
    return jsonify({"message": "Transaction deleted."})


# ==================== DIVERSIFICATION ANALYSER ====================

@user_bp.route("/diversification", methods=["GET", "POST"])
def diversification_analysis():
    """Analyse either logged-in user's portfolio or a user-supplied custom holdings list."""
    holdings_input = []
    source_label = "Custom Sample"

    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        holdings_input = data.get("holdings", [])
        if not isinstance(holdings_input, list):
            return jsonify({"error": "Holdings must be a list."}), 400
        source_label = "Custom Allocation Input"
    else:
        user = get_current_user()
        if not user:
            return jsonify({
                "has_holdings": False,
                "requires_auth": True,
                "source_label": "Sign In Required for Personal Portfolio",
                "message": "Sign in to load your active portfolio, or use the What-If Custom Analyser below.",
            })
        port = Portfolio.query.filter_by(user_id=user.id).first()
        if port:
            rows = PortfolioHolding.query.filter(PortfolioHolding.portfolio_id == port.id, PortfolioHolding.quantity > 0).all()
            stocks = [r.stock for r in rows if r.stock]
            quotes = fetch_batch_quotes(stocks)
            for r in rows:
                if not r.stock:
                    continue
                ltp = quotes.get(r.stock.symbol, {}).get("price") or r.avg_buy_price
                holdings_input.append({
                    "symbol": r.stock.symbol,
                    "name": r.stock.name,
                    "sector": r.stock.sector,
                    "cap_category": r.stock.cap_category,
                    "value": round(r.quantity * ltp, 2),
                })
            source_label = "Your Active Portfolio"

    if not holdings_input:
        return jsonify({
            "has_holdings": False,
            "source_label": source_label,
            "message": "No holdings available yet. Add stocks in My Portfolio or use the What-If Custom Analyser below.",
        })

    # Normalize custom items from Stock table if only symbol & amount given
    normalized = []
    total_val = 0.0
    for item in holdings_input:
        sym = str(item.get("symbol", "")).upper()
        st = Stock.query.filter_by(symbol=sym).first() if sym else None
        val = float(item.get("value") or item.get("amount") or 0)
        if val <= 0:
            continue
        total_val += val
        normalized.append({
            "symbol": sym or "UNKNOWN",
            "name": item.get("name") or (st.name if st else sym),
            "sector": item.get("sector") or (st.sector if st else "Other"),
            "cap_category": item.get("cap_category") or (st.cap_category if st else "Unclassified"),
            "value": round(val, 2),
        })

    if total_val <= 0:
        return jsonify({"has_holdings": False, "source_label": source_label, "message": "Provide positive values to analyse."})

    sector_map: Dict[str, float] = {}
    cap_map: Dict[str, float] = {}
    for h in normalized:
        h["pct"] = round((h["value"] / total_val) * 100, 2)
        sector_map[h["sector"]] = sector_map.get(h["sector"], 0.0) + h["value"]
        cap_map[h["cap_category"]] = cap_map.get(h["cap_category"], 0.0) + h["value"]

    sector_alloc = sorted(
        [{"name": k, "value": round(v, 2), "pct": round((v / total_val) * 100, 2)} for k, v in sector_map.items()],
        key=lambda x: x["pct"],
        reverse=True,
    )
    cap_alloc = sorted(
        [{"name": k, "value": round(v, 2), "pct": round((v / total_val) * 100, 2)} for k, v in cap_map.items()],
        key=lambda x: x["pct"],
        reverse=True,
    )
    stock_alloc = sorted(normalized, key=lambda x: x["pct"], reverse=True)

    # HHI concentration index (0-10000; <1500 well diversified, >2500 concentrated)
    hhi = sum((s["pct"]) ** 2 for s in stock_alloc)
    observations = []
    suggestions = []

    top_stock = stock_alloc[0]
    top_sector = sector_alloc[0]
    if top_stock["pct"] > 30:
        observations.append(f"High single-stock concentration: {top_stock['symbol']} accounts for {top_stock['pct']}% of total value.")
        suggestions.append("Educational note: Keeping individual stock exposure below 20–25% helps limit single-company event risk.")
    if top_sector["pct"] > 40:
        observations.append(f"Sector concentration alert: {top_sector['name']} makes up {top_sector['pct']}% of your portfolio.")
        suggestions.append(f"Consider studying uncorrelated sectors (e.g., FMCG, Pharma, IT, or Banking outside {top_sector['name']}) for balance.")
    if len(sector_alloc) < 3:
        observations.append(f"Only {len(sector_alloc)} sector(s) represented.")
        suggestions.append("Broadening across 4–6 distinct sectors typically reduces cyclical volatility.")
    if len(stock_alloc) < 5:
        observations.append(f"Compact portfolio of {len(stock_alloc)} stock(s) carries higher idiosyncratic risk.")
    if not observations:
        observations.append("Your allocation spans multiple sectors and stocks without extreme single-name concentration.")
        suggestions.append("Continue reviewing sector weights periodically as market prices shift.")

    concentration_level = "High Concentration Risk" if hhi > 2500 else ("Moderate Concentration" if hhi > 1500 else "Well Diversified")

    return jsonify({
        "has_holdings": True,
        "source_label": source_label,
        "total_value": round(total_val, 2),
        "concentration_level": concentration_level,
        "hhi_score": round(hhi),
        "stock_allocation": stock_alloc,
        "sector_allocation": sector_alloc,
        "cap_allocation": cap_alloc,
        "observations": observations,
        "suggestions": suggestions,
        "disclaimer": "Educational diversification diagnostics only — not certified financial advice.",
    })


# ==================== WATCHLISTS ====================

@user_bp.route("/watchlists", methods=["GET"])
@login_required
def get_watchlists():
    lists = Watchlist.query.filter_by(user_id=g.current_user.id).order_by(Watchlist.id.asc()).all()
    if not lists:
        wl = Watchlist(user_id=g.current_user.id, name="My Watchlist", description="Default NSE/BSE watchlist")
        db.session.add(wl)
        db.session.commit()
        lists = [wl]

    all_stocks = []
    for wl in lists:
        for item in wl.items:
            if item.stock:
                all_stocks.append(item.stock)
    quotes = fetch_batch_quotes(all_stocks, exchange="NSE")

    out = []
    for wl in lists:
        items = []
        for item in wl.items:
            if not item.stock:
                continue
            q = quotes.get(item.stock.symbol, {})
            items.append({
                "id": item.id,
                "stock_id": item.stock_id,
                "symbol": item.stock.symbol,
                "name": item.stock.name,
                "sector": item.stock.sector,
                "price": q.get("price"),
                "change": q.get("change"),
                "pct_change": q.get("pct_change"),
                "data_timestamp": q.get("data_timestamp"),
            })
        out.append({"id": wl.id, "name": wl.name, "description": wl.description, "stocks": items})

    return jsonify({"watchlists": out})


@user_bp.route("/watchlists", methods=["POST"])
@login_required
def create_watchlist():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Watchlist name is required."}), 400
    wl = Watchlist(user_id=g.current_user.id, name=name[:80], description=str(data.get("description") or "")[:200])
    db.session.add(wl)
    db.session.commit()
    return jsonify({"watchlist": {"id": wl.id, "name": wl.name, "description": wl.description, "stocks": []}}), 201


@user_bp.route("/watchlists/<int:wl_id>", methods=["DELETE"])
@login_required
def delete_watchlist(wl_id: int):
    wl = Watchlist.query.filter_by(id=wl_id, user_id=g.current_user.id).first()
    if not wl:
        return jsonify({"error": "Watchlist not found."}), 404
    db.session.delete(wl)
    db.session.commit()
    return jsonify({"message": "Watchlist deleted."})


@user_bp.route("/watchlists/<int:wl_id>/stocks", methods=["POST"])
@login_required
def add_to_watchlist(wl_id: int):
    wl = Watchlist.query.filter_by(id=wl_id, user_id=g.current_user.id).first()
    if not wl:
        return jsonify({"error": "Watchlist not found."}), 404
    data = request.get_json(silent=True) or {}
    symbol = (data.get("symbol") or "").strip().upper()
    stock = Stock.query.filter_by(symbol=symbol).first()
    if not stock:
        return jsonify({"error": f"Stock {symbol} not found."}), 404
    existing = WatchlistStock.query.filter_by(watchlist_id=wl.id, stock_id=stock.id).first()
    if existing:
        return jsonify({"message": f"{symbol} is already in {wl.name}."}), 200
    db.session.add(WatchlistStock(watchlist_id=wl.id, stock_id=stock.id))
    db.session.commit()
    return jsonify({"message": f"Added {symbol} to {wl.name}."}), 201


@user_bp.route("/watchlists/<int:wl_id>/stocks/<symbol>", methods=["DELETE"])
@login_required
def remove_from_watchlist(wl_id: int, symbol: str):
    wl = Watchlist.query.filter_by(id=wl_id, user_id=g.current_user.id).first()
    if not wl:
        return jsonify({"error": "Watchlist not found."}), 404
    stock = Stock.query.filter_by(symbol=symbol.upper()).first()
    if not stock:
        return jsonify({"error": "Stock not found."}), 404
    WatchlistStock.query.filter_by(watchlist_id=wl.id, stock_id=stock.id).delete()
    db.session.commit()
    return jsonify({"message": f"Removed {symbol.upper()} from {wl.name}."})


# ==================== PRICE ALERTS ====================

@user_bp.route("/alerts", methods=["GET"])
@login_required
def get_alerts():
    alerts = PriceAlert.query.filter_by(user_id=g.current_user.id).order_by(PriceAlert.created_at.desc()).all()
    stocks = [a.stock for a in alerts if a.stock]
    quotes = fetch_batch_quotes(stocks, exchange="NSE")
    return jsonify({
        "alerts": [
            {
                "id": a.id,
                "symbol": a.stock.symbol if a.stock else "",
                "name": a.stock.name if a.stock else "",
                "condition_type": a.condition_type,
                "target_value": a.target_value,
                "reference_price": a.reference_price,
                "current_price": quotes.get(a.stock.symbol, {}).get("price") if a.stock else None,
                "note": a.note,
                "is_active": a.is_active,
                "is_triggered": a.is_triggered,
                "triggered_price": a.triggered_price,
                "triggered_at": a.triggered_at.isoformat() if a.triggered_at else None,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in alerts
        ],
        "monitoring_note": "Alerts are evaluated via scheduled delayed background polling (yfinance), not instant live exchange ticks.",
    })


@user_bp.route("/alerts", methods=["POST"])
@login_required
def create_alert():
    data = request.get_json(silent=True) or {}
    symbol = (data.get("symbol") or "").strip().upper()
    cond = (data.get("condition_type") or "ABOVE").strip().upper()
    try:
        target = float(data.get("target_value", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Target value must be numeric."}), 400

    if cond not in ("ABOVE", "BELOW", "PCT_CHANGE_UP", "PCT_CHANGE_DOWN"):
        return jsonify({"error": "Invalid alert condition type."}), 400
    if target <= 0:
        return jsonify({"error": "Target value must be positive."}), 400

    stock = Stock.query.filter_by(symbol=symbol).first()
    if not stock:
        return jsonify({"error": f"Stock {symbol} not found."}), 404

    q = fetch_stock_quote(symbol) or {}
    alert = PriceAlert(
        user_id=g.current_user.id,
        stock_id=stock.id,
        condition_type=cond,
        target_value=target,
        reference_price=q.get("price"),
        note=str(data.get("note") or "")[:200],
    )
    db.session.add(alert)
    db.session.commit()
    return jsonify({"message": f"Price alert created for {symbol}.", "id": alert.id}), 201


@user_bp.route("/alerts/<int:alert_id>", methods=["DELETE"])
@login_required
def delete_alert(alert_id: int):
    alert = PriceAlert.query.filter_by(id=alert_id, user_id=g.current_user.id).first()
    if not alert:
        return jsonify({"error": "Alert not found."}), 404
    db.session.delete(alert)
    db.session.commit()
    return jsonify({"message": "Alert deleted."})


@user_bp.route("/alerts/check-now", methods=["POST"])
@login_required
def check_alerts_now():
    triggered = evaluate_price_alerts(current_app._get_current_object())
    return jsonify({"triggered_count": triggered, "message": f"Evaluated active alerts against latest available quotes ({triggered} triggered)."})


# ==================== PAPER TRADING ====================

@user_bp.route("/paper-trading", methods=["GET"])
@login_required
def get_paper_account():
    acct = PaperTradingAccount.query.filter_by(user_id=g.current_user.id).first()
    if not acct:
        acct = PaperTradingAccount(user_id=g.current_user.id, initial_balance=100000.0, cash_balance=100000.0)
        db.session.add(acct)
        db.session.commit()

    holdings = PaperTradingHolding.query.filter(PaperTradingHolding.account_id == acct.id, PaperTradingHolding.quantity > 0).all()
    stocks = [h.stock for h in holdings if h.stock]
    quotes = fetch_batch_quotes(stocks, exchange="NSE")

    holdings_out = []
    holdings_value = 0.0
    invested_value = 0.0
    for h in holdings:
        if not h.stock:
            continue
        q = quotes.get(h.stock.symbol, {})
        ltp = q.get("price") or h.avg_price
        cur_val = round(h.quantity * ltp, 2)
        cost_val = round(h.quantity * h.avg_price, 2)
        pnl = round(cur_val - cost_val, 2)
        pnl_pct = round((pnl / cost_val) * 100, 2) if cost_val > 0 else 0.0
        holdings_value += cur_val
        invested_value += cost_val
        holdings_out.append({
            "symbol": h.stock.symbol,
            "name": h.stock.name,
            "sector": h.stock.sector,
            "quantity": h.quantity,
            "avg_price": round(h.avg_price, 2),
            "current_price": ltp,
            "current_value": cur_val,
            "pnl": pnl,
            "pnl_pct": pnl_pct,
            "data_timestamp": q.get("data_timestamp"),
        })

    txs = (
        PaperTradingTransaction.query.filter_by(account_id=acct.id)
        .order_by(PaperTradingTransaction.created_at.desc())
        .limit(50)
        .all()
    )
    total_equity = round(acct.cash_balance + holdings_value, 2)
    overall_pnl = round(total_equity - acct.initial_balance, 2)

    return jsonify({
        "is_simulated": True,
        "simulation_notice": "SIMULATED PAPER TRADING ONLY — Virtual ₹1,00,000 balance. No real orders are ever placed on NSE or BSE.",
        "account": {
            "initial_balance": acct.initial_balance,
            "cash_balance": round(acct.cash_balance, 2),
            "holdings_value": round(holdings_value, 2),
            "total_equity": total_equity,
            "overall_pnl": overall_pnl,
            "overall_pnl_pct": round((overall_pnl / acct.initial_balance) * 100, 2),
            "reset_count": acct.reset_count,
        },
        "holdings": holdings_out,
        "transactions": [
            {
                "id": t.id,
                "symbol": t.stock.symbol if t.stock else "",
                "tx_type": t.tx_type,
                "quantity": t.quantity,
                "price": t.price,
                "total_amount": t.total_amount,
                "is_simulated": True,
                "price_source_timestamp": t.price_source_timestamp,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in txs
        ],
    })


@user_bp.route("/paper-trading/order", methods=["POST"])
@login_required
def place_paper_order():
    data = request.get_json(silent=True) or {}
    symbol = (data.get("symbol") or "").strip().upper()
    tx_type = (data.get("tx_type") or "BUY").strip().upper()
    try:
        qty = int(data.get("quantity", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Quantity must be a whole positive integer."}), 400

    if tx_type not in ("BUY", "SELL") or qty <= 0:
        return jsonify({"error": "Provide valid BUY/SELL order type and positive integer quantity."}), 400

    stock = Stock.query.filter_by(symbol=symbol).first()
    if not stock:
        return jsonify({"error": f"Stock {symbol} not found."}), 404

    quote = fetch_stock_quote(symbol, exchange="NSE")
    if not quote or quote.get("price") is None:
        return jsonify({"error": f"Latest available market price for {symbol} is currently unavailable. Cannot execute simulated order."}), 503

    exec_price = float(quote["price"])
    total_amt = round(exec_price * qty, 2)

    acct = PaperTradingAccount.query.filter_by(user_id=g.current_user.id).first()
    if not acct:
        acct = PaperTradingAccount(user_id=g.current_user.id, initial_balance=100000.0, cash_balance=100000.0)
        db.session.add(acct)
        db.session.flush()

    holding = PaperTradingHolding.query.filter_by(account_id=acct.id, stock_id=stock.id).first()

    if tx_type == "BUY":
        if total_amt > acct.cash_balance:
            return jsonify({"error": f"Insufficient virtual cash (₹{acct.cash_balance:,.2f}) for ₹{total_amt:,.2f} order."}), 400
        acct.cash_balance = round(acct.cash_balance - total_amt, 2)
        if holding:
            new_qty = holding.quantity + qty
            holding.avg_price = round(((holding.quantity * holding.avg_price) + total_amt) / new_qty, 2)
            holding.quantity = new_qty
        else:
            db.session.add(PaperTradingHolding(account_id=acct.id, stock_id=stock.id, quantity=qty, avg_price=exec_price))
    else:
        if not holding or holding.quantity < qty:
            avail = int(holding.quantity) if holding else 0
            return jsonify({"error": f"Insufficient virtual shares of {symbol} (held: {avail})."}), 400
        acct.cash_balance = round(acct.cash_balance + total_amt, 2)
        holding.quantity -= qty
        if holding.quantity <= 0:
            db.session.delete(holding)

    db.session.add(
        PaperTradingTransaction(
            account_id=acct.id,
            stock_id=stock.id,
            tx_type=tx_type,
            quantity=qty,
            price=exec_price,
            total_amount=total_amt,
            is_simulated=True,
            price_source_timestamp=str(quote.get("data_timestamp") or ""),
        )
    )
    db.session.commit()
    return jsonify({
        "message": f"SIMULATED {tx_type} order executed: {qty} {symbol} @ ₹{exec_price:,.2f}.",
        "is_simulated": True,
    }), 201


@user_bp.route("/paper-trading/reset", methods=["POST"])
@login_required
def reset_paper_account():
    acct = PaperTradingAccount.query.filter_by(user_id=g.current_user.id).first()
    if acct:
        PaperTradingHolding.query.filter_by(account_id=acct.id).delete()
        PaperTradingTransaction.query.filter_by(account_id=acct.id).delete()
        acct.cash_balance = 100000.0
        acct.initial_balance = 100000.0
        acct.reset_count += 1
        db.session.commit()
    return jsonify({"message": "Virtual paper trading portfolio reset to ₹1,00,000."})


# ==================== CALCULATORS ====================

@user_bp.route("/calculators/<calc_type>", methods=["POST"])
def run_calculator(calc_type: str):
    data = request.get_json(silent=True) or {}

    def _num(key, default=None):
        v = data.get(key, default)
        if v is None or v == "":
            return None
        f = float(v)
        if not math.isfinite(f):
            raise ValueError(f"Invalid numeric value for {key}.")
        return f

    try:
        if calc_type == "sip":
            return jsonify(calculate_sip(_num("monthly_investment", 5000), _num("annual_return_pct", 12), int(_num("years", 10))))
        if calc_type == "lumpsum":
            return jsonify(calculate_lumpsum(_num("principal", 100000), _num("annual_return_pct", 12), int(_num("years", 10))))
        if calc_type == "cagr":
            return jsonify(calculate_cagr(_num("initial_value", 100000), _num("final_value", 200000), _num("years", 5)))
        if calc_type == "brokerage":
            return jsonify(calculate_brokerage(
                _num("buy_price", 1000),
                _num("sell_price", 1100),
                int(_num("quantity", 10)),
                segment=str(data.get("segment", "delivery")),
                exchange=str(data.get("exchange", "NSE")),
                brokerage_flat=_num("brokerage_flat", 20.0),
                brokerage_pct=_num("brokerage_pct", 0.0),
                stt_rate_pct=_num("stt_rate_pct"),
                exchange_txn_rate_pct=_num("exchange_txn_rate_pct"),
                sebi_rate_pct=_num("sebi_rate_pct", 0.0001),
                stamp_duty_rate_pct=_num("stamp_duty_rate_pct"),
                gst_rate_pct=_num("gst_rate_pct", 18.0),
                ipft_rate_pct=_num("ipft_rate_pct"),
                dp_charges=_num("dp_charges", 0.0),
                financial_year=str(data.get("financial_year", "FY 2026-27"))[:40],
            ))
        if calc_type == "tax":
            return jsonify(calculate_capital_gains_tax(
                _num("stcg_amount", 50000),
                _num("ltcg_amount", 200000),
                financial_year=str(data.get("financial_year", "FY 2026-27"))[:40],
                stcg_rate_pct=_num("stcg_rate_pct"),
                ltcg_rate_pct=_num("ltcg_rate_pct"),
                ltcg_exemption=_num("ltcg_exemption"),
                surcharge_pct=_num("surcharge_pct", 0.0),
                cess_pct=_num("cess_pct"),
            ))
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({"error": "Unknown calculator type."}), 404


# ==================== RISK ASSESSMENT ====================

@user_bp.route("/risk-assessment", methods=["POST"])
def assess_risk():
    data = request.get_json(silent=True) or {}

    def _score(key, default):
        try:
            return max(1, min(3, int(data.get(key, default))))
        except (TypeError, ValueError):
            return default

    # Each answer scored 1 (conservative) to 3 (aggressive)
    scores = [
        _score("duration_score", 2),
        _score("goal_score", 2),
        _score("tolerance_score", 2),
        _score("experience_score", 1),
        _score("amount_score", 2),
        _score("liquidity_score", 2),
    ]
    total = sum(scores)
    if total <= 9:
        category = "Conservative"
        summary = "Your answers indicate a preference for capital preservation, lower volatility, and high liquidity."
        allocation_example = "Educational illustration: Higher weight toward liquid/debt instruments and defensive large-cap equities."
    elif total <= 14:
        category = "Moderate"
        summary = "Your answers balance long-term growth objectives with measured tolerance for temporary market drawdowns."
        allocation_example = "Educational illustration: Diversified mix of large-cap core equities, select mid-caps, and fixed-income stability."
    else:
        category = "Aggressive"
        summary = "Your answers reflect a longer horizon, higher market experience, and willingness to withstand sharper short-term volatility."
        allocation_example = "Educational illustration: Higher equity orientation across large, mid, and selectively researched small caps with strict diversification."

    # Persist to profile if logged in
    user = get_current_user()
    if user and user.profile:
        user.profile.risk_profile = category
        db.session.commit()

    return jsonify({
        "risk_category": category,
        "total_score": total,
        "max_score": 18,
        "summary": summary,
        "allocation_example": allocation_example,
        "risk_concepts": [
            {"name": "Market Risk", "explanation": "Risk that broad macroeconomic events, RBI rate moves, or recessions pull down nearly all equities simultaneously."},
            {"name": "Volatility Risk", "explanation": "Magnitude of short-term price swings; high-beta and small-cap stocks typically fluctuate more widely."},
            {"name": "Liquidity Risk", "explanation": "Difficulty buying or selling shares quickly near fair price in thinly traded stocks."},
            {"name": "Concentration Risk", "explanation": "Over-reliance on a single company or small group of correlated stocks."},
            {"name": "Sector Risk", "explanation": "Industry-wide headwinds (e.g., regulatory changes in banking/pharma or IT demand slowdowns)."},
            {"name": "Diversification", "explanation": "Spreading exposure across uncorrelated sectors and asset classes to mitigate company-specific shocks."},
        ],
        "disclaimer": "This is an educational self-reflection tool — NOT a SEBI-certified financial suitability assessment.",
    })


# ==================== AI ASSISTANT ====================

@user_bp.route("/ai/chat", methods=["POST"])
def ai_chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    history = data.get("history") or []
    if not message:
        return jsonify({"error": "Please enter a question."}), 400
    user = get_current_user()
    res = ask_stockwise_ai(message, user_id=user.id if user else None, history=history)
    return jsonify(res)


# ==================== LEARNING CENTRE ====================

@user_bp.route("/learning/topics", methods=["GET"])
def get_learning_topics():
    user = get_current_user()
    progress_map = {}
    if user:
        rows = LearningProgress.query.filter_by(user_id=user.id).all()
        progress_map = {
            r.topic_slug: {"completed": r.completed, "quiz_score": r.quiz_score, "quiz_total": r.quiz_total}
            for r in rows
        }

    topics_out = []
    for t in LEARNING_TOPICS:
        p = progress_map.get(t["slug"], {"completed": False, "quiz_score": None, "quiz_total": None})
        topics_out.append({**t, "progress": p})

    completed_count = sum(1 for t in topics_out if t["progress"]["completed"])
    return jsonify({
        "topics": topics_out,
        "glossary": GLOSSARY,
        "completed_count": completed_count,
        "total_topics": len(LEARNING_TOPICS),
    })


@user_bp.route("/learning/progress", methods=["POST"])
@login_required
def save_learning_progress():
    data = request.get_json(silent=True) or {}
    slug = (data.get("topic_slug") or "").strip()
    if not any(t["slug"] == slug for t in LEARNING_TOPICS):
        return jsonify({"error": "Invalid topic slug."}), 404

    row = LearningProgress.query.filter_by(user_id=g.current_user.id, topic_slug=slug).first()
    if not row:
        row = LearningProgress(user_id=g.current_user.id, topic_slug=slug)
        db.session.add(row)

    if "completed" in data:
        row.completed = bool(data["completed"])
    if "quiz_score" in data and "quiz_total" in data:
        row.quiz_score = int(data["quiz_score"])
        row.quiz_total = int(data["quiz_total"])
        row.completed = True

    db.session.commit()
    return jsonify({"message": "Learning progress saved."})
