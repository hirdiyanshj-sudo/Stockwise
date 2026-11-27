import csv
import io
import re
import yfinance as yf
from flask import Blueprint, Response, jsonify, request

from models import Stock, db
from services.market_data import (
    compute_sector_performance,
    fetch_indices,
    fetch_stock_fundamentals,
    fetch_stock_history,
    get_explorer_universe,
    get_market_status,
    get_screener_data,
)
from services.news_ipo_fiidii import fetch_fii_dii_activity, fetch_ipo_data, fetch_market_news
from services.recommendations import score_stock_educationally
from services.technicals import compute_technical_indicators

market_bp = Blueprint("market", __name__, url_prefix="/api/market")

SYMBOL_RE = re.compile(r"^[A-Z0-9&-]{1,20}$")
ALLOWED_SORTS = {
    "price",
    "pct_change",
    "market_cap_cr",
    "pe_ratio",
    "eps",
    "roe",
    "roce",
    "debt_to_equity",
    "dividend_yield",
    "revenue_growth",
    "profit_growth",
}


def _clean_exchange(raw: str) -> str:
    ex = (raw or "NSE").strip().upper()
    return ex if ex in ("NSE", "BSE") else "NSE"


@market_bp.route("/dashboard", methods=["GET"])
def dashboard():
    exchange = _clean_exchange(request.args.get("exchange"))
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    indices_data = fetch_indices(force_refresh=force_refresh)
    explorer = get_explorer_universe(exchange=exchange, force_refresh=force_refresh)
    stocks = [s for s in explorer.get("stocks", []) if s.get("price") is not None]

    gainers = sorted(stocks, key=lambda x: x.get("pct_change") or -999, reverse=True)[:6]
    losers = sorted(stocks, key=lambda x: x.get("pct_change") or 999)[:6]
    most_active = sorted(stocks, key=lambda x: x.get("volume") or 0, reverse=True)[:6]
    trending = sorted(stocks, key=lambda x: abs(x.get("pct_change") or 0), reverse=True)[:6]
    total_volume = sum(x.get("volume") or 0 for x in stocks)

    sectors = compute_sector_performance(exchange=exchange, force_refresh=False)
    news = fetch_market_news(limit=6)

    return jsonify({
        "indices": indices_data.get("indices", []),
        "market_status": indices_data.get("market_status", get_market_status()),
        "market_overview": {
            "tracked_stocks": len(explorer.get("stocks", [])),
            "priced_stocks": len(stocks),
            "unavailable_stocks": len(explorer.get("stocks", [])) - len(stocks),
            "advances": sum(1 for x in stocks if (x.get("pct_change") or 0) > 0),
            "declines": sum(1 for x in stocks if (x.get("pct_change") or 0) < 0),
            "unchanged": sum(1 for x in stocks if (x.get("pct_change") or 0) == 0),
            "tracked_universe_volume": total_volume,
            "volume_note": "Total volume across StockWise tracked NSE/BSE equity universe (not full-exchange turnover).",
        },
        "top_gainers": gainers,
        "top_losers": losers,
        "most_active": most_active,
        "trending": trending,
        "sectors": sectors.get("sectors", []),
        "recent_news": news.get("articles", []),
        "fetched_at": explorer.get("fetched_at"),
        "data_source": explorer.get("data_source"),
        "is_delayed": True,
        "is_cached": bool(explorer.get("is_cached", False) or indices_data.get("is_cached", False)),
    })


@market_bp.route("/indices", methods=["GET"])
def indices():
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    return jsonify(fetch_indices(force_refresh=force_refresh))


@market_bp.route("/stocks", methods=["GET"])
def list_stocks():
    exchange = _clean_exchange(request.args.get("exchange"))
    q = (request.args.get("q") or "").strip().lower()
    sector = (request.args.get("sector") or "").strip()
    cap = (request.args.get("cap") or "").strip()
    index_filter = (request.args.get("index") or "").strip()

    explorer = get_explorer_universe(exchange=exchange)
    items = explorer.get("stocks", [])

    if q:
        items = [
            s for s in items
            if q in (s.get("symbol") or "").lower()
            or q in (s.get("name") or "").lower()
            or q in (s.get("nse_symbol") or "").lower()
            or q in (s.get("bse_code") or "").lower()
            or q in (s.get("sector") or "").lower()
        ]
    if sector and sector.upper() != "ALL":
        items = [s for s in items if (s.get("sector") or "").lower() == sector.lower()]
    if cap and cap.upper() != "ALL":
        items = [s for s in items if (s.get("cap_category") or "").lower() == cap.lower()]
    if index_filter and index_filter.upper() != "ALL":
        items = [s for s in items if index_filter.lower() in (s.get("index_memberships") or "").lower()]

    return jsonify({
        "stocks": items,
        "count": len(items),
        "exchange": exchange,
        "fetched_at": explorer.get("fetched_at"),
        "data_source": explorer.get("data_source"),
        "is_cached": bool(explorer.get("is_cached", False)),
    })


@market_bp.route("/stocks", methods=["POST"])
def add_stock_symbol():
    """Allow users to add custom NSE/BSE stock symbols after validating format and verifying via yfinance."""
    data = request.get_json(silent=True) or {}
    raw_symbol = (data.get("symbol") or "").strip().upper().replace(".NS", "").replace(".BO", "")
    exchange = _clean_exchange(data.get("exchange"))
    bse_code = (data.get("bse_code") or "").strip()[:20] or None

    if not SYMBOL_RE.match(raw_symbol):
        return jsonify({"error": "Provide a valid NSE/BSE stock symbol (A-Z, 0-9, &, - up to 20 chars)."}), 400

    existing = Stock.query.filter_by(symbol=raw_symbol).first()
    if existing:
        return jsonify({"stock": {"symbol": existing.symbol, "name": existing.name}, "message": "Symbol already exists in StockWise universe."}), 200

    nse_sym = f"{raw_symbol}.NS"
    bse_sym = f"{raw_symbol}.BO"
    probe_ticker = bse_sym if exchange == "BSE" else nse_sym

    try:
        t = yf.Ticker(probe_ticker)
        hist = t.history(period="5d", interval="1d")
        if hist is None or hist.empty:
            alt = nse_sym if exchange == "BSE" else bse_sym
            t = yf.Ticker(alt)
            hist = t.history(period="5d", interval="1d")
        if hist is None or hist.empty:
            return jsonify({"error": f"Could not verify market data for {raw_symbol} on Yahoo Finance (.NS / .BO)."}), 404
        info = t.info or {}
    except Exception as exc:
        return jsonify({"error": f"Failed to verify ticker via yfinance: {exc}"}), 400

    mkt_cap = info.get("marketCap")
    cap_cat = "Large Cap"
    if mkt_cap:
        cr = mkt_cap / 1e7
        if cr < 5000:
            cap_cat = "Small Cap"
        elif cr < 20000:
            cap_cat = "Mid Cap"

    new_stock = Stock(
        symbol=raw_symbol,
        nse_symbol=nse_sym,
        bse_symbol=bse_sym,
        bse_code=bse_code,
        name=info.get("longName") or info.get("shortName") or raw_symbol,
        sector=info.get("sector") or str(data.get("sector") or "Other")[:80],
        industry=info.get("industry") or "N/A",
        cap_category=cap_cat,
        index_memberships="User Added",
        headquarters=", ".join(filter(None, [info.get("city"), info.get("country")])) or "India",
        website=info.get("website") or "",
        description=info.get("longBusinessSummary") or f"User-added Indian equity symbol ({raw_symbol}).",
        is_user_added=True,
    )
    db.session.add(new_stock)
    db.session.commit()

    return jsonify({
        "stock": {
            "id": new_stock.id,
            "symbol": new_stock.symbol,
            "name": new_stock.name,
            "sector": new_stock.sector,
            "cap_category": new_stock.cap_category,
        },
        "message": f"Added {new_stock.name} ({new_stock.symbol}) to StockWise Explorer.",
    }), 201


@market_bp.route("/stocks/<symbol>", methods=["GET"])
def stock_detail(symbol: str):
    exchange = _clean_exchange(request.args.get("exchange"))
    sym_upper = symbol.strip().upper()
    if not SYMBOL_RE.match(sym_upper):
        return jsonify({"error": "Invalid stock symbol."}), 400

    detail = fetch_stock_fundamentals(sym_upper, exchange=exchange, include_statements=True)

    st = Stock.query.filter_by(symbol=sym_upper).first()
    peers = []
    if st:
        peer_rows = Stock.query.filter(Stock.sector == st.sector, Stock.symbol != sym_upper).limit(4).all()
        for p in peer_rows:
            pf = fetch_stock_fundamentals(p.symbol, exchange=exchange, include_statements=False)
            peers.append({
                "symbol": pf["symbol"],
                "name": pf["name"],
                "price": pf.get("price"),
                "pct_change": pf.get("pct_change"),
                "market_cap_cr": pf.get("market_cap_cr"),
                "pe_ratio": pf.get("pe_ratio"),
                "roe": pf.get("roe"),
                "debt_to_equity": pf.get("debt_to_equity"),
            })

    detail["peers"] = peers
    return jsonify(detail)


@market_bp.route("/stocks/<symbol>/history", methods=["GET"])
def stock_history(symbol: str):
    sym_upper = symbol.strip().upper()
    if not SYMBOL_RE.match(sym_upper):
        return jsonify({"error": "Invalid stock symbol."}), 400
    period_range = request.args.get("range", "1Y")
    exchange = _clean_exchange(request.args.get("exchange"))
    return jsonify(fetch_stock_history(sym_upper, period_range=period_range, exchange=exchange))


@market_bp.route("/stocks/<symbol>/technicals", methods=["GET"])
def stock_technicals(symbol: str):
    sym_upper = symbol.strip().upper()
    if not SYMBOL_RE.match(sym_upper):
        return jsonify({"error": "Invalid stock symbol."}), 400
    period_range = request.args.get("range", "1Y")
    exchange = _clean_exchange(request.args.get("exchange"))
    hist = fetch_stock_history(sym_upper, period_range=period_range, exchange=exchange)
    tech = compute_technical_indicators(hist.get("candles", []))
    return jsonify({
        "symbol": sym_upper,
        "exchange": exchange,
        "range": period_range.upper(),
        "frequency": hist.get("frequency"),
        "data_timestamp": hist.get("data_timestamp"),
        "data_source": hist.get("data_source"),
        "is_delayed": True,
        "is_cached": bool(hist.get("is_cached", False)),
        "note": hist.get("note"),
        **tech,
    })


def _apply_screener_filters(rows, params):
    preset = (params.get("preset") or "").strip().lower()
    sector = (params.get("sector") or "").strip()
    cap = (params.get("cap") or "").strip()

    def _f(name):
        v = params.get(name)
        if v is None or v == "":
            return None
        try:
            return float(v)
        except ValueError:
            return None

    min_price = _f("min_price")
    max_price = _f("max_price")
    min_mcap = _f("min_mcap")
    max_mcap = _f("max_mcap")
    min_pe = _f("min_pe")
    max_pe = _f("max_pe")
    min_eps = _f("min_eps")
    min_roe = _f("min_roe")
    min_roce = _f("min_roce")
    max_de = _f("max_de")
    min_div = _f("min_div")
    min_rev_g = _f("min_rev_growth")
    min_prof_g = _f("min_profit_growth")

    if preset == "undervalued":
        max_pe = max_pe if max_pe is not None else 25.0
        min_roe = min_roe if min_roe is not None else 12.0
        max_de = max_de if max_de is not None else 1.0
    elif preset == "high_roe":
        min_roe = min_roe if min_roe is not None else 18.0
    elif preset == "low_debt":
        max_de = max_de if max_de is not None else 0.35
    elif preset == "dividend":
        min_div = min_div if min_div is not None else 1.5
    elif preset == "high_growth":
        min_rev_g = min_rev_g if min_rev_g is not None else 12.0
    elif preset == "large_cap":
        cap = "Large Cap"
    elif preset == "mid_cap":
        cap = "Mid Cap"
    elif preset == "small_cap":
        cap = "Small Cap"

    filtered = []
    for r in rows:
        if sector and sector.upper() != "ALL" and (r.get("sector") or "").lower() != sector.lower():
            continue
        if cap and cap.upper() != "ALL" and (r.get("cap_category") or "").lower() != cap.lower():
            continue

        price = r.get("price")
        mcap = r.get("market_cap_cr")
        pe = r.get("pe_ratio")
        eps = r.get("eps")
        roe = r.get("roe")
        roce = r.get("roce")
        de = r.get("debt_to_equity")
        div = r.get("dividend_yield")
        rev_g = r.get("revenue_growth")
        prof_g = r.get("profit_growth")

        if min_price is not None and (price is None or price < min_price):
            continue
        if max_price is not None and (price is None or price > max_price):
            continue
        if min_mcap is not None and (mcap is None or mcap < min_mcap):
            continue
        if max_mcap is not None and (mcap is None or mcap > max_mcap):
            continue
        if min_pe is not None and (pe is None or pe < min_pe):
            continue
        if max_pe is not None and (pe is None or pe > max_pe):
            continue
        if min_eps is not None and (eps is None or eps < min_eps):
            continue
        if min_roe is not None and (roe is None or roe < min_roe):
            continue
        if min_roce is not None and (roce is None or roce < min_roce):
            continue
        if max_de is not None and (de is None or de > max_de):
            continue
        if min_div is not None and (div is None or div < min_div):
            continue
        if min_rev_g is not None and (rev_g is None or rev_g < min_rev_g):
            continue
        if min_prof_g is not None and (prof_g is None or prof_g < min_prof_g):
            continue

        filtered.append(r)

    sort_by = params.get("sort_by", "market_cap_cr")
    if sort_by not in ALLOWED_SORTS:
        sort_by = "market_cap_cr"
    sort_dir = params.get("sort_dir", "desc").lower()
    reverse = sort_dir != "asc"

    # Always keep missing (None) values at the end regardless of sort direction
    non_null = [r for r in filtered if r.get(sort_by) is not None]
    nulls = [r for r in filtered if r.get(sort_by) is None]
    non_null.sort(key=lambda x: x.get(sort_by), reverse=reverse)
    return non_null + nulls


@market_bp.route("/screener", methods=["GET"])
def screener():
    exchange = _clean_exchange(request.args.get("exchange"))
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    rows = get_screener_data(exchange=exchange, force_refresh=force_refresh)
    filtered = _apply_screener_filters(rows, request.args)
    return jsonify({
        "stocks": filtered,
        "total_matched": len(filtered),
        "total_universe": len(rows),
        "undervalued_note": "Undervalued preset applies multi-factor quality & valuation filters (P/E <= 25, ROE >= 12%, Debt/Equity <= 1.0) — never P/E alone.",
        "data_source": "yfinance (Yahoo Finance - delayed/historical)",
        "is_cached": any(r.get("is_cached") for r in rows),
    })


@market_bp.route("/screener/export", methods=["GET"])
def screener_export():
    exchange = _clean_exchange(request.args.get("exchange"))
    rows = get_screener_data(exchange=exchange)
    filtered = _apply_screener_filters(rows, request.args)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Symbol", "Company", "Sector", "Cap Category", "Index", "Price (INR)", "Change (%)",
        "Market Cap (Cr)", "P/E", "EPS", "ROE (%)", "ROCE (%)", "Debt/Equity",
        "Dividend Yield (%)", "Revenue Growth (%)", "Profit Growth (%)", "Quote Status", "Data Timestamp"
    ])
    for r in filtered:
        writer.writerow([
            r.get("symbol"), r.get("name"), r.get("sector"), r.get("cap_category"),
            r.get("index_memberships"), r.get("price"), r.get("pct_change"), r.get("market_cap_cr"),
            r.get("pe_ratio"), r.get("eps"), r.get("roe"), r.get("roce"), r.get("debt_to_equity"),
            r.get("dividend_yield"), r.get("revenue_growth"), r.get("profit_growth"),
            r.get("quote_status"), r.get("data_timestamp"),
        ])

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=stockwise_screener_export.csv"},
    )


@market_bp.route("/compare", methods=["GET"])
def compare_companies():
    raw_syms = request.args.get("symbols", "TCS,INFY")
    range_str = request.args.get("range", "1Y")
    exchange = _clean_exchange(request.args.get("exchange"))
    symbols = [s.strip().upper() for s in raw_syms.split(",") if s.strip() and SYMBOL_RE.match(s.strip().upper())][:4]

    if len(symbols) < 2:
        return jsonify({"error": "Please select between 2 and 4 valid symbols to compare."}), 400

    companies = []
    histories = {}
    for sym in symbols:
        companies.append(fetch_stock_fundamentals(sym, exchange=exchange, include_statements=True))
        hist = fetch_stock_history(sym, period_range=range_str, exchange=exchange)
        candles = hist.get("candles", [])
        if candles:
            base = candles[0]["close"] or 1
            histories[sym] = [
                {"time": c["time"], "close": c["close"], "indexed_return_pct": round(((c["close"] - base) / base) * 100, 2)}
                for c in candles if c.get("close") is not None
            ]
        else:
            histories[sym] = []

    time_map = {}
    for sym, pts in histories.items():
        for p in pts:
            time_map.setdefault(p["time"], {"time": p["time"]})[sym] = p["indexed_return_pct"]
    merged_series = [time_map[t] for t in sorted(time_map.keys())]

    return jsonify({
        "companies": companies,
        "performance_series": merged_series,
        "range": range_str,
        "exchange": exchange,
        "data_source": "yfinance (Yahoo Finance)",
    })


@market_bp.route("/recommendations", methods=["GET"])
def recommendations():
    exchange = _clean_exchange(request.args.get("exchange"))
    category = request.args.get("category", "ALL")
    rows = get_screener_data(exchange=exchange)
    scored = [score_stock_educationally(r) for r in rows]

    if category and category.upper() != "ALL":
        scored = [s for s in scored if any(category.lower() == c.lower() for c in s["categories"])]

    scored.sort(key=lambda x: (x.get("fundamental_score") is not None, x.get("fundamental_score") or 0), reverse=True)
    return jsonify({
        "recommendations": scored,
        "categories": [
            "Strong Fundamentals",
            "High Growth",
            "Dividend-Focused",
            "Low Debt",
            "High Valuation Risk",
            "High Volatility",
        ],
        "disclaimer": "Educational classification only — NOT certified investment advice. Equity investments are subject to market risks.",
    })


@market_bp.route("/sectors", methods=["GET"])
def sectors():
    exchange = _clean_exchange(request.args.get("exchange"))
    return jsonify(compute_sector_performance(exchange=exchange))


@market_bp.route("/news", methods=["GET"])
def news():
    category = request.args.get("category", "ALL")
    try:
        limit = max(1, min(60, int(request.args.get("limit", "40"))))
    except ValueError:
        limit = 40
    return jsonify(fetch_market_news(category=category, limit=limit))


@market_bp.route("/ipo", methods=["GET"])
def ipos():
    return jsonify(fetch_ipo_data())


@market_bp.route("/fii-dii", methods=["GET"])
def fii_dii():
    return jsonify(fetch_fii_dii_activity())
