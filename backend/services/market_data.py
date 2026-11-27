from concurrent.futures import ThreadPoolExecutor, as_completed
import copy
import json
import math
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import yfinance as yf

from config import Config
from models import MarketCache, Stock, db
from services.stock_universe import INDICES, SECTORS

IST = timezone(timedelta(hours=5, minutes=30))

_MEMORY_CACHE: Dict[str, Dict[str, Any]] = {}
_CACHE_LOCK = threading.Lock()


def _safe_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 4)
    except (TypeError, ValueError):
        return None


def _safe_round(val: Any, digits: int = 2) -> Optional[float]:
    f = _safe_float(val)
    if f is None:
        return None
    return round(f, digits)


def get_market_status() -> Dict[str, Any]:
    now_ist = datetime.now(IST)
    weekday = now_ist.weekday()  # 0=Mon, 6=Sun
    hhmm = now_ist.hour * 60 + now_ist.minute

    if weekday >= 5:
        status = "CLOSED"
        reason = "Weekend (NSE & BSE closed)"
    elif 9 * 60 <= hhmm < 9 * 60 + 15:
        status = "PRE_OPEN"
        reason = "NSE/BSE Pre-Open Session (09:00 - 09:15 IST)"
    elif 9 * 60 + 15 <= hhmm <= 15 * 60 + 30:
        status = "OPEN"
        reason = "Regular Trading Hours (09:15 - 15:30 IST)"
    else:
        status = "CLOSED"
        reason = "After Market Hours (Regular hours: 09:15 - 15:30 IST)"

    return {
        "status": status,
        "reason": reason,
        "ist_time": now_ist.strftime("%Y-%m-%d %H:%M:%S IST"),
        "data_feed_type": "Delayed / Historical via Yahoo Finance (yfinance)",
        "disclaimer": "Quotes via yfinance may be delayed by 15+ minutes or reflect latest available close; not an official direct exchange live feed.",
    }


def _determine_quote_status(ts_str: Optional[str], is_cached: bool = False) -> str:
    if not ts_str:
        return "UNAVAILABLE"
    if is_cached:
        return "CACHED"
    now_ist = datetime.now(IST)
    today_str = now_ist.strftime("%Y-%m-%d")
    market = get_market_status()
    if market["status"] == "OPEN" and ts_str.startswith(today_str):
        return "DELAYED"
    return "HISTORICAL"


def _get_cached_entry(key: str) -> Optional[Tuple[Any, datetime]]:
    now = datetime.now(timezone.utc)
    with _CACHE_LOCK:
        entry = _MEMORY_CACHE.get(key)
        if entry and entry["expires_at"] > now:
            return copy.deepcopy(entry["payload"]), entry["fetched_at"]

    try:
        row = MarketCache.query.filter_by(cache_key=key).first()
        if row:
            exp = row.expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            fetched = row.fetched_at
            if fetched.tzinfo is None:
                fetched = fetched.replace(tzinfo=timezone.utc)
            if exp > now:
                payload = json.loads(row.payload_json)
                with _CACHE_LOCK:
                    _MEMORY_CACHE[key] = {"payload": payload, "expires_at": exp, "fetched_at": fetched}
                return copy.deepcopy(payload), fetched
    except Exception:
        pass
    return None


def _get_cached(key: str) -> Optional[Any]:
    res = _get_cached_entry(key)
    return res[0] if res else None


def _get_stale_cached(key: str) -> Optional[Any]:
    with _CACHE_LOCK:
        entry = _MEMORY_CACHE.get(key)
        if entry:
            return copy.deepcopy(entry["payload"])
    try:
        row = MarketCache.query.filter_by(cache_key=key).first()
        if row:
            return json.loads(row.payload_json)
    except Exception:
        pass
    return None


def _set_cached(key: str, data_type: str, payload: Any, ttl_seconds: int, source: str = "yfinance", is_delayed: bool = True):
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=ttl_seconds)
    with _CACHE_LOCK:
        _MEMORY_CACHE[key] = {"payload": copy.deepcopy(payload), "expires_at": expires, "fetched_at": now}

    try:
        serialized = json.dumps(payload, default=str)
        row = MarketCache.query.filter_by(cache_key=key).first()
        if row:
            row.payload_json = serialized
            row.data_type = data_type
            row.source = source
            row.is_delayed = is_delayed
            row.fetched_at = now
            row.expires_at = expires
        else:
            row = MarketCache(
                cache_key=key,
                data_type=data_type,
                payload_json=serialized,
                source=source,
                is_delayed=is_delayed,
                fetched_at=now,
                expires_at=expires,
            )
            db.session.add(row)
        db.session.commit()
    except Exception:
        db.session.rollback()


def _extract_quote_from_df(df: pd.DataFrame, ticker: str) -> Optional[Dict[str, Any]]:
    if df is None or df.empty:
        return None
    clean = df.dropna(subset=["Close"])
    if clean.empty:
        return None

    latest = clean.iloc[-1]
    prev = clean.iloc[-2] if len(clean) >= 2 else clean.iloc[-1]
    price = _safe_round(latest["Close"], 2)
    prev_close = _safe_round(prev["Close"], 2)
    open_price = _safe_round(latest["Open"], 2)
    high_price = _safe_round(latest["High"], 2)
    low_price = _safe_round(latest["Low"], 2)
    volume = int(latest["Volume"]) if not pd.isna(latest.get("Volume")) else None

    if price is None:
        return None

    change = round(price - prev_close, 2) if prev_close else 0.0
    pct_change = round((change / prev_close) * 100, 2) if prev_close else 0.0
    ts = clean.index[-1]
    ts_str = ts.strftime("%Y-%m-%d %H:%M") if hasattr(ts, "strftime") else str(ts)

    return {
        "ticker": ticker,
        "price": price,
        "previous_close": prev_close,
        "open": open_price,
        "high": high_price,
        "low": low_price,
        "volume": volume,
        "change": change,
        "pct_change": pct_change,
        "data_timestamp": ts_str,
        "data_source": "yfinance (Yahoo Finance)",
        "is_delayed": True,
        "is_cached": False,
        "quote_status": _determine_quote_status(ts_str, is_cached=False),
    }


def _mark_cached_indices(payload: Dict[str, Any], stale: bool = False) -> Dict[str, Any]:
    out = copy.deepcopy(payload)
    out["is_cached"] = True
    if stale:
        out["from_stale_cache"] = True
    for idx in out.get("indices", []):
        if idx.get("available"):
            idx["is_cached"] = True
            idx["quote_status"] = "CACHED"
        else:
            idx["quote_status"] = "UNAVAILABLE"
    return out


def fetch_indices(force_refresh: bool = False) -> Dict[str, Any]:
    cache_key = "market_indices_v2"
    if not force_refresh:
        cached_entry = _get_cached_entry(cache_key)
        if cached_entry:
            return _mark_cached_indices(cached_entry[0], stale=False)

    results = []
    now_str = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")

    for idx in INDICES:
        quote = None
        used_symbol = idx["symbol"]
        try:
            hist = yf.Ticker(used_symbol).history(period="5d", interval="1d", auto_adjust=False)
            quote = _extract_quote_from_df(hist, used_symbol)
        except Exception:
            quote = None

        if quote:
            results.append({
                "code": idx["code"],
                "name": idx["name"],
                "symbol": used_symbol,
                "exchange": idx["exchange"],
                "value": quote["price"],
                "previous_close": quote["previous_close"],
                "open": quote["open"],
                "high": quote["high"],
                "low": quote["low"],
                "change": quote["change"],
                "pct_change": quote["pct_change"],
                "volume": quote["volume"],
                "data_timestamp": quote["data_timestamp"],
                "data_source": quote["data_source"],
                "is_delayed": True,
                "is_cached": False,
                "quote_status": quote["quote_status"],
                "available": True,
            })
        else:
            results.append({
                "code": idx["code"],
                "name": idx["name"],
                "symbol": idx["symbol"],
                "exchange": idx["exchange"],
                "value": None,
                "previous_close": None,
                "open": None,
                "high": None,
                "low": None,
                "change": None,
                "pct_change": None,
                "volume": None,
                "data_timestamp": None,
                "data_source": "Unavailable",
                "is_delayed": True,
                "is_cached": False,
                "quote_status": "UNAVAILABLE",
                "available": False,
            })

    payload = {
        "indices": results,
        "fetched_at": now_str,
        "is_cached": False,
        "data_source": "yfinance (Yahoo Finance)",
        "market_status": get_market_status(),
    }

    if any(r["available"] for r in results):
        _set_cached(cache_key, "indices", payload, Config.MARKET_CACHE_TTL)
        return payload

    stale = _get_stale_cached(cache_key)
    if stale:
        return _mark_cached_indices(stale, stale=True)
    return payload


def fetch_batch_quotes(stocks: List[Stock], exchange: str = "NSE", force_refresh: bool = False) -> Dict[str, Dict[str, Any]]:
    """Fetch latest available OHLCV quotes for a list of Stock records efficiently."""
    if not stocks:
        return {}

    tickers = []
    stock_by_ticker = {}
    for st in stocks:
        t = st.bse_symbol if (exchange == "BSE" and st.bse_symbol) else (st.nse_symbol or f"{st.symbol}.NS")
        tickers.append(t)
        stock_by_ticker[t] = st

    cache_key = f"batch_quotes_{exchange}_{len(tickers)}"
    if not force_refresh:
        cached = _get_cached(cache_key)
        if cached and all(st.symbol in cached for st in stocks):
            for sym, q in cached.items():
                q["is_cached"] = True
                if q.get("price") is not None:
                    q["quote_status"] = "CACHED"
            return cached

    quotes: Dict[str, Dict[str, Any]] = {}
    try:
        df = yf.download(
            tickers=tickers,
            period="5d",
            interval="1d",
            group_by="ticker",
            auto_adjust=False,
            progress=False,
            threads=True,
        )
        if df is not None and not df.empty:
            is_multi = isinstance(df.columns, pd.MultiIndex)
            for t, st in stock_by_ticker.items():
                try:
                    sub = df[t] if is_multi else df
                    q = _extract_quote_from_df(sub, t)
                    if q:
                        q["symbol"] = st.symbol
                        q["exchange"] = exchange
                        quotes[st.symbol] = q
                except Exception:
                    continue
    except Exception:
        pass

    if quotes:
        _set_cached(cache_key, "batch_quotes", quotes, Config.MARKET_CACHE_TTL)
        return quotes

    stale = _get_stale_cached(cache_key)
    if stale:
        for q in stale.values():
            q["is_cached"] = True
            if q.get("price") is not None:
                q["quote_status"] = "CACHED"
        return stale
    return {}


def fetch_stock_quote(symbol: str, exchange: str = "NSE") -> Optional[Dict[str, Any]]:
    st = Stock.query.filter_by(symbol=symbol.upper()).first()
    ticker = (
        st.bse_symbol if (st and exchange == "BSE" and st.bse_symbol)
        else (st.nse_symbol if st else (f"{symbol.upper()}.BO" if exchange == "BSE" else f"{symbol.upper()}.NS"))
    )
    cache_key = f"quote_{ticker}"
    cached = _get_cached(cache_key)
    if cached:
        cached["is_cached"] = True
        if cached.get("price") is not None:
            cached["quote_status"] = "CACHED"
        return cached

    try:
        hist = yf.Ticker(ticker).history(period="5d", interval="1d", auto_adjust=False)
        q = _extract_quote_from_df(hist, ticker)
        if q:
            q["symbol"] = symbol.upper()
            q["exchange"] = exchange
            _set_cached(cache_key, "quote", q, Config.INTRADAY_CACHE_TTL)
            return q
    except Exception:
        pass

    stale = _get_stale_cached(cache_key)
    if stale:
        stale["is_cached"] = True
        if stale.get("price") is not None:
            stale["quote_status"] = "CACHED"
    return stale


def fetch_stock_history(symbol: str, period_range: str = "1Y", exchange: str = "NSE") -> Dict[str, Any]:
    st = Stock.query.filter_by(symbol=symbol.upper()).first()
    ticker = (
        st.bse_symbol if (st and exchange == "BSE" and st.bse_symbol)
        else (st.nse_symbol if st else (f"{symbol.upper()}.BO" if exchange == "BSE" else f"{symbol.upper()}.NS"))
    )

    range_map = {
        "1D": ("1d", "5m", "5-minute intraday"),
        "5D": ("5d", "15m", "15-minute intraday"),
        "1M": ("1mo", "1d", "Daily"),
        "6M": ("6mo", "1d", "Daily"),
        "1Y": ("1y", "1d", "Daily"),
        "5Y": ("5y", "1wk", "Weekly"),
        "MAX": ("max", "1mo", "Monthly"),
    }
    yf_period, yf_interval, freq_label = range_map.get(period_range.upper(), ("1y", "1d", "Daily"))
    cache_key = f"hist_{ticker}_{period_range.upper()}"
    cached = _get_cached(cache_key)
    if cached:
        cached["is_cached"] = True
        return cached

    df = pd.DataFrame()
    note = None
    try:
        df = yf.Ticker(ticker).history(period=yf_period, interval=yf_interval, auto_adjust=False)
        if (df is None or df.empty) and period_range.upper() == "1D":
            df = yf.Ticker(ticker).history(period="5d", interval="15m", auto_adjust=False)
            if df is not None and not df.empty:
                last_date = df.index[-1].date()
                df = df[df.index.date == last_date]
                freq_label = "15-minute (last trading session)"
                note = "Market closed or intraday feed unavailable for today; showing last available trading session."
    except Exception as exc:
        note = f"Failed to fetch historical candles: {exc}"

    candles = []
    if df is not None and not df.empty:
        df = df.dropna(subset=["Close"])
        for idx, row in df.iterrows():
            if yf_interval in ("5m", "15m"):
                ts_str = idx.strftime("%Y-%m-%d %H:%M")
                unix_ts = int(idx.timestamp())
            else:
                ts_str = idx.strftime("%Y-%m-%d")
                unix_ts = int(idx.timestamp())
            candles.append({
                "time": ts_str,
                "timestamp": unix_ts,
                "open": _safe_round(row["Open"], 2),
                "high": _safe_round(row["High"], 2),
                "low": _safe_round(row["Low"], 2),
                "close": _safe_round(row["Close"], 2),
                "volume": int(row["Volume"]) if not pd.isna(row.get("Volume")) else 0,
            })

    payload = {
        "symbol": symbol.upper(),
        "ticker": ticker,
        "exchange": exchange,
        "range": period_range.upper(),
        "frequency": freq_label,
        "candles": candles,
        "data_timestamp": candles[-1]["time"] if candles else None,
        "data_source": "yfinance (Yahoo Finance)",
        "is_delayed": True,
        "is_cached": False,
        "note": note,
    }
    if candles:
        ttl = Config.INTRADAY_CACHE_TTL if period_range.upper() in ("1D", "5D") else Config.MARKET_CACHE_TTL
        _set_cached(cache_key, "history", payload, ttl)
        return payload

    stale = _get_stale_cached(cache_key)
    if stale:
        stale["is_cached"] = True
        return stale
    return payload


def _compute_roce(ticker_obj: yf.Ticker) -> Optional[float]:
    try:
        fin = ticker_obj.financials
        bs = ticker_obj.balance_sheet
        if fin is None or fin.empty or bs is None or bs.empty:
            return None
        ebit = None
        for label in ("EBIT", "Operating Income", "Operating Revenue"):
            if label in fin.index:
                val = fin.loc[label].iloc[0]
                if not pd.isna(val):
                    ebit = float(val)
                    break
        total_assets = None
        if "Total Assets" in bs.index:
            val = bs.loc["Total Assets"].iloc[0]
            if not pd.isna(val):
                total_assets = float(val)
        curr_liab = 0.0
        for label in ("Current Liabilities", "Total Current Liabilities"):
            if label in bs.index:
                val = bs.loc[label].iloc[0]
                if not pd.isna(val):
                    curr_liab = float(val)
                    break
        if ebit is not None and total_assets is not None:
            cap_employed = total_assets - curr_liab
            if cap_employed > 0:
                return round((ebit / cap_employed) * 100, 2)
    except Exception:
        pass
    return None


def _extract_financial_statements(ticker_obj: yf.Ticker) -> Dict[str, Any]:
    annual = []
    quarterly = []
    dividends = []

    try:
        fin = ticker_obj.financials
        if fin is not None and not fin.empty:
            for col in list(fin.columns)[:4]:
                period = col.strftime("%Y-%m-%d") if hasattr(col, "strftime") else str(col)
                rev = None
                for k in ("Total Revenue", "Operating Revenue"):
                    if k in fin.index and not pd.isna(fin.loc[k, col]):
                        rev = _safe_round(float(fin.loc[k, col]) / 1e7, 2)
                        break
                net_inc = None
                for k in ("Net Income", "Net Income Common Stockholders"):
                    if k in fin.index and not pd.isna(fin.loc[k, col]):
                        net_inc = _safe_round(float(fin.loc[k, col]) / 1e7, 2)
                        break
                op_inc = None
                for k in ("Operating Income", "EBIT"):
                    if k in fin.index and not pd.isna(fin.loc[k, col]):
                        op_inc = _safe_round(float(fin.loc[k, col]) / 1e7, 2)
                        break
                annual.append({
                    "period": period,
                    "revenue_cr": rev,
                    "net_profit_cr": net_inc,
                    "operating_profit_cr": op_inc,
                })
    except Exception:
        pass

    try:
        qfin = ticker_obj.quarterly_financials
        if qfin is not None and not qfin.empty:
            for col in list(qfin.columns)[:4]:
                period = col.strftime("%Y-%m-%d") if hasattr(col, "strftime") else str(col)
                rev = None
                for k in ("Total Revenue", "Operating Revenue"):
                    if k in qfin.index and not pd.isna(qfin.loc[k, col]):
                        rev = _safe_round(float(qfin.loc[k, col]) / 1e7, 2)
                        break
                net_inc = None
                for k in ("Net Income", "Net Income Common Stockholders"):
                    if k in qfin.index and not pd.isna(qfin.loc[k, col]):
                        net_inc = _safe_round(float(qfin.loc[k, col]) / 1e7, 2)
                        break
                quarterly.append({
                    "period": period,
                    "revenue_cr": rev,
                    "net_profit_cr": net_inc,
                })
    except Exception:
        pass

    try:
        divs = ticker_obj.dividends
        if divs is not None and not divs.empty:
            recent = divs.tail(10)
            for idx, val in recent.items():
                dividends.append({
                    "date": idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx),
                    "amount": _safe_round(val, 2),
                })
            dividends.reverse()
    except Exception:
        pass

    return {
        "annual": list(reversed(annual)),
        "quarterly": list(reversed(quarterly)),
        "dividends": dividends,
    }


def _build_fundamental_payload(
    sym: str,
    stock_meta: Optional[Dict[str, Any]],
    exchange: str,
    ticker: str,
    info: Dict[str, Any],
    quote: Dict[str, Any],
    roce: Optional[float],
    statements: Dict[str, Any],
) -> Dict[str, Any]:
    price = _safe_round(info.get("currentPrice") or info.get("regularMarketPrice") or quote.get("price"), 2)
    prev_close = _safe_round(info.get("previousClose") or quote.get("previous_close"), 2)
    change = round(price - prev_close, 2) if (price is not None and prev_close) else quote.get("change")
    pct_change = round((change / prev_close) * 100, 2) if (change is not None and prev_close) else quote.get("pct_change")

    mkt_cap = _safe_round(info.get("marketCap") / 1e7, 2) if info.get("marketCap") else None
    cap_cat = stock_meta.get("cap_category") if stock_meta else "Unknown"
    if mkt_cap is not None:
        if mkt_cap >= 20000:
            cap_cat = "Large Cap"
        elif mkt_cap >= 5000:
            cap_cat = "Mid Cap"
        else:
            cap_cat = "Small Cap"

    roe = _safe_round(info.get("returnOnEquity") * 100, 2) if info.get("returnOnEquity") is not None else None
    op_margin = _safe_round(info.get("operatingMargins") * 100, 2) if info.get("operatingMargins") is not None else None
    profit_margin = _safe_round(info.get("profitMargins") * 100, 2) if info.get("profitMargins") is not None else None
    rev_growth = _safe_round(info.get("revenueGrowth") * 100, 2) if info.get("revenueGrowth") is not None else None
    earnings_growth = _safe_round(info.get("earningsGrowth") * 100, 2) if info.get("earningsGrowth") is not None else None
    div_yield = _safe_round(info.get("dividendYield") * 100, 2) if info.get("dividendYield") is not None else None
    if div_yield is not None and div_yield > 25:
        div_yield = round(div_yield / 100, 2)

    debt_to_equity = _safe_round(info.get("debtToEquity") / 100, 2) if info.get("debtToEquity") is not None else None
    revenue_cr = _safe_round(info.get("totalRevenue") / 1e7, 2) if info.get("totalRevenue") else None
    net_profit_cr = _safe_round(info.get("netIncomeToCommon") / 1e7, 2) if info.get("netIncomeToCommon") else None

    if net_profit_cr is None and statements["annual"]:
        net_profit_cr = statements["annual"][-1].get("net_profit_cr")
    if revenue_cr is None and statements["annual"]:
        revenue_cr = statements["annual"][-1].get("revenue_cr")

    if earnings_growth is None and len(statements["annual"]) >= 2:
        p1 = statements["annual"][-2].get("net_profit_cr")
        p2 = statements["annual"][-1].get("net_profit_cr")
        if p1 and p2 is not None and p1 > 0:
            earnings_growth = round(((p2 - p1) / abs(p1)) * 100, 2)

    strengths, weaknesses, risks = [], [], []
    if roe is not None:
        if roe >= 15:
            strengths.append(f"Strong Return on Equity (ROE) of {roe}% indicating efficient use of shareholder capital.")
        elif roe < 8:
            weaknesses.append(f"Subdued ROE of {roe}%, below typical 15% quality benchmark.")
    if debt_to_equity is not None:
        if debt_to_equity <= 0.3:
            strengths.append(f"Conservative leverage with Debt-to-Equity ratio of {debt_to_equity}.")
        elif debt_to_equity > 1.2:
            weaknesses.append(f"Elevated leverage with Debt-to-Equity ratio of {debt_to_equity}.")
            risks.append("Interest rate and refinancing risk due to higher debt load.")
    if rev_growth is not None and rev_growth >= 12:
        strengths.append(f"Healthy revenue expansion ({rev_growth}% YoY).")
    elif rev_growth is not None and rev_growth < 0:
        weaknesses.append(f"Top-line contraction ({rev_growth}% YoY revenue growth).")
    if op_margin is not None and op_margin >= 18:
        strengths.append(f"Healthy operating profitability margin ({op_margin}%).")
    if div_yield is not None and div_yield >= 1.5:
        strengths.append(f"Consistent income potential with {div_yield}% dividend yield.")
    pe = _safe_round(info.get("trailingPE"), 2)
    if pe is not None and pe > 45:
        risks.append(f"Valuation sensitivity: Trailing P/E of {pe}x leaves limited margin of safety if growth slows.")
    beta = _safe_round(info.get("beta"), 2)
    if beta is not None and beta > 1.25:
        risks.append(f"Higher historical price volatility (Beta {beta}) relative to the broader market.")

    if not risks:
        risks.append("General equity market volatility, macroeconomic shifts, and sector-specific regulatory changes apply.")

    now_ist = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")
    ts = quote.get("data_timestamp") or (now_ist if price is not None else None)
    return {
        "symbol": sym,
        "nse_symbol": stock_meta.get("nse_symbol") if stock_meta else f"{sym}.NS",
        "bse_symbol": stock_meta.get("bse_symbol") if stock_meta else f"{sym}.BO",
        "bse_code": stock_meta.get("bse_code") if stock_meta else None,
        "name": (stock_meta.get("name") if stock_meta else None) or info.get("longName") or info.get("shortName") or sym,
        "sector": (stock_meta.get("sector") if stock_meta else None) or info.get("sector") or "Other",
        "industry": (stock_meta.get("industry") if stock_meta else None) or info.get("industry") or "N/A",
        "cap_category": cap_cat,
        "index_memberships": stock_meta.get("index_memberships", "") if stock_meta else "",
        "headquarters": (stock_meta.get("headquarters") if stock_meta else None) or ", ".join(filter(None, [info.get("city"), info.get("country")])) or "India",
        "website": (stock_meta.get("website") if stock_meta else None) or info.get("website") or "",
        "description": (stock_meta.get("description") if stock_meta else None) or info.get("longBusinessSummary") or "Description unavailable from feed.",
        "exchange": exchange,
        "ticker": ticker,
        "price": price,
        "previous_close": prev_close,
        "open": _safe_round(info.get("open") or quote.get("open"), 2),
        "day_high": _safe_round(info.get("dayHigh") or quote.get("high"), 2),
        "day_low": _safe_round(info.get("dayLow") or quote.get("low"), 2),
        "fifty_two_week_high": _safe_round(info.get("fiftyTwoWeekHigh"), 2),
        "fifty_two_week_low": _safe_round(info.get("fiftyTwoWeekLow"), 2),
        "volume": info.get("volume") or quote.get("volume"),
        "change": change,
        "pct_change": pct_change,
        "market_cap_cr": mkt_cap,
        "pe_ratio": pe,
        "forward_pe": _safe_round(info.get("forwardPE"), 2),
        "eps": _safe_round(info.get("trailingEps"), 2),
        "book_value": _safe_round(info.get("bookValue"), 2),
        "pb_ratio": _safe_round(info.get("priceToBook"), 2),
        "roe": roe,
        "roce": roce,
        "debt_to_equity": debt_to_equity,
        "current_ratio": _safe_round(info.get("currentRatio"), 2),
        "revenue_cr": revenue_cr,
        "net_profit_cr": net_profit_cr,
        "operating_margin": op_margin,
        "profit_margin": profit_margin,
        "revenue_growth": rev_growth,
        "profit_growth": earnings_growth,
        "dividend_yield": div_yield,
        "beta": beta,
        "statements": statements,
        "analysis": {"strengths": strengths, "weaknesses": weaknesses, "risks": risks},
        "data_timestamp": ts,
        "fetched_at": now_ist,
        "data_source": "yfinance (Yahoo Finance)" if price is not None else "Unavailable",
        "is_delayed": True,
        "is_cached": False,
        "quote_status": quote.get("quote_status") or _determine_quote_status(ts, is_cached=False),
    }


def _stock_to_meta(st: Optional[Stock]) -> Optional[Dict[str, Any]]:
    if not st:
        return None
    return {
        "symbol": st.symbol,
        "nse_symbol": st.nse_symbol,
        "bse_symbol": st.bse_symbol,
        "bse_code": st.bse_code,
        "name": st.name,
        "sector": st.sector,
        "industry": st.industry,
        "cap_category": st.cap_category,
        "index_memberships": st.index_memberships,
        "headquarters": st.headquarters,
        "website": st.website,
        "description": st.description,
    }


def fetch_stock_fundamentals(symbol: str, exchange: str = "NSE", include_statements: bool = True) -> Dict[str, Any]:
    sym = symbol.upper()
    st = Stock.query.filter_by(symbol=sym).first()
    ticker = (
        st.bse_symbol if (st and exchange == "BSE" and st.bse_symbol)
        else (st.nse_symbol if st else (f"{sym}.BO" if exchange == "BSE" else f"{sym}.NS"))
    )

    cache_key = f"fundamentals_{ticker}_{'full' if include_statements else 'lite'}"
    cached = _get_cached(cache_key)
    if cached:
        cached["is_cached"] = True
        if cached.get("price") is not None:
            cached["quote_status"] = "CACHED"
        return cached

    t_obj = yf.Ticker(ticker)
    try:
        info = t_obj.info or {}
    except Exception:
        info = {}

    quote = fetch_stock_quote(sym, exchange) or {}
    roce = _compute_roce(t_obj) if include_statements else None
    statements = _extract_financial_statements(t_obj) if include_statements else {"annual": [], "quarterly": [], "dividends": []}
    result = _build_fundamental_payload(sym, _stock_to_meta(st), exchange, ticker, info, quote, roce, statements)

    if result["price"] is not None:
        ttl = Config.MARKET_CACHE_TTL if include_statements else 1800
        _set_cached(cache_key, "fundamentals", result, ttl)
        return result

    stale = _get_stale_cached(cache_key)
    if stale:
        stale["is_cached"] = True
        stale["quote_status"] = "CACHED"
        return stale
    return result


def get_explorer_universe(exchange: str = "NSE", force_refresh: bool = False) -> Dict[str, Any]:
    """Return all DB stocks enriched with latest available prices and cached fundamental snapshots."""
    cache_key = f"explorer_snapshot_{exchange}"
    if not force_refresh:
        cached = _get_cached(cache_key)
        if cached:
            cached["is_cached"] = True
            for item in cached.get("stocks", []):
                if item.get("price") is not None:
                    item["is_cached"] = True
                    item["quote_status"] = "CACHED"
                else:
                    item["quote_status"] = "UNAVAILABLE"
            return cached

    stocks = Stock.query.order_by(Stock.id.asc()).all()
    quotes = fetch_batch_quotes(stocks, exchange=exchange, force_refresh=force_refresh)

    items = []
    for st in stocks:
        q = quotes.get(st.symbol, {})
        ticker = st.bse_symbol if (exchange == "BSE" and st.bse_symbol) else (st.nse_symbol or f"{st.symbol}.NS")
        lite_cache = _get_cached(f"fundamentals_{ticker}_full") or _get_cached(f"fundamentals_{ticker}_lite")
        price = q.get("price")
        items.append({
            "id": st.id,
            "symbol": st.symbol,
            "nse_symbol": st.nse_symbol,
            "bse_symbol": st.bse_symbol,
            "bse_code": st.bse_code,
            "name": st.name,
            "sector": st.sector,
            "industry": st.industry,
            "cap_category": st.cap_category,
            "index_memberships": st.index_memberships,
            "price": price,
            "previous_close": q.get("previous_close"),
            "open": q.get("open"),
            "high": q.get("high"),
            "low": q.get("low"),
            "volume": q.get("volume"),
            "change": q.get("change"),
            "pct_change": q.get("pct_change"),
            "market_cap_cr": lite_cache.get("market_cap_cr") if lite_cache else None,
            "pe_ratio": lite_cache.get("pe_ratio") if lite_cache else None,
            "roe": lite_cache.get("roe") if lite_cache else None,
            "debt_to_equity": lite_cache.get("debt_to_equity") if lite_cache else None,
            "dividend_yield": lite_cache.get("dividend_yield") if lite_cache else None,
            "data_timestamp": q.get("data_timestamp"),
            "data_source": q.get("data_source", "yfinance (Yahoo Finance)" if price is not None else "Unavailable"),
            "is_delayed": True,
            "is_cached": bool(q.get("is_cached", False)),
            "quote_status": q.get("quote_status") or ("UNAVAILABLE" if price is None else _determine_quote_status(q.get("data_timestamp"), bool(q.get("is_cached", False)))),
        })

    payload = {
        "stocks": items,
        "count": len(items),
        "exchange": exchange,
        "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
        "data_source": "yfinance (Yahoo Finance - delayed/historical)",
        "is_cached": False,
    }
    if any(i["price"] is not None for i in items):
        _set_cached(cache_key, "explorer", payload, Config.MARKET_CACHE_TTL)
        return payload

    stale = _get_stale_cached(cache_key)
    if stale:
        stale["is_cached"] = True
        return stale
    return payload


def _fetch_info_worker(sym: str, ticker: str, stock_meta: Dict[str, Any], exchange: str, quote: Dict[str, Any]) -> Tuple[str, Dict[str, Any]]:
    """Thread-safe worker: only performs network yfinance .info fetch (no SQLAlchemy calls)."""
    try:
        info = yf.Ticker(ticker).info or {}
    except Exception:
        info = {}
    payload = _build_fundamental_payload(
        sym,
        stock_meta,
        exchange,
        ticker,
        info,
        quote,
        None,
        {"annual": [], "quarterly": [], "dividends": []},
    )
    return f"fundamentals_{ticker}_lite", payload


def get_screener_data(exchange: str = "NSE", force_refresh: bool = False) -> List[Dict[str, Any]]:
    """
    Build fundamental dataset across the stock universe efficiently:
    1) Check 30-min screener cache first.
    2) Batch-download OHLCV quotes in one yf.download call.
    3) Fetch missing per-stock lite fundamentals concurrently via ThreadPoolExecutor (no SQLAlchemy inside worker threads),
       then cache each item + the full screener list on the main thread.
    """
    cache_key = f"screener_universe_{exchange}"
    if not force_refresh:
        cached = _get_cached(cache_key)
        if cached:
            for item in cached:
                item["is_cached"] = True
                if item.get("price") is not None:
                    item["quote_status"] = "CACHED"
            return cached

    stocks = Stock.query.order_by(Stock.id.asc()).all()
    quotes = fetch_batch_quotes(stocks, exchange=exchange, force_refresh=force_refresh)

    results_by_sym: Dict[str, Dict[str, Any]] = {}
    to_fetch: List[Tuple[str, str, Dict[str, Any], Dict[str, Any]]] = []

    for st in stocks:
        ticker = st.bse_symbol if (exchange == "BSE" and st.bse_symbol) else (st.nse_symbol or f"{st.symbol}.NS")
        q = quotes.get(st.symbol, {})
        if not force_refresh:
            cached_lite = _get_cached(f"fundamentals_{ticker}_full") or _get_cached(f"fundamentals_{ticker}_lite")
            if cached_lite:
                cached_lite["is_cached"] = True
                if cached_lite.get("price") is None and q.get("price") is not None:
                    cached_lite["price"] = q["price"]
                    cached_lite["pct_change"] = q.get("pct_change")
                    cached_lite["change"] = q.get("change")
                if cached_lite.get("price") is not None:
                    cached_lite["quote_status"] = "CACHED"
                results_by_sym[st.symbol] = cached_lite
                continue
        to_fetch.append((st.symbol, ticker, _stock_to_meta(st), q))

    if to_fetch:
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = [
                pool.submit(_fetch_info_worker, sym, ticker, meta, exchange, q)
                for sym, ticker, meta, q in to_fetch
            ]
            for fut in as_completed(futures):
                try:
                    item_cache_key, payload = fut.result()
                    results_by_sym[payload["symbol"]] = payload
                    if payload.get("price") is not None:
                        _set_cached(item_cache_key, "fundamentals", payload, 1800)
                except Exception:
                    continue

    results = [results_by_sym[st.symbol] for st in stocks if st.symbol in results_by_sym]
    if any(r.get("price") is not None for r in results):
        _set_cached(cache_key, "screener", results, 1800)
        return results

    stale = _get_stale_cached(cache_key)
    if stale:
        for r in stale:
            r["is_cached"] = True
            if r.get("price") is not None:
                r["quote_status"] = "CACHED"
        return stale
    return results


def compute_sector_performance(exchange: str = "NSE", force_refresh: bool = False) -> Dict[str, Any]:
    explorer = get_explorer_universe(exchange=exchange, force_refresh=force_refresh)
    items = [s for s in explorer.get("stocks", []) if s.get("price") is not None]

    sector_map: Dict[str, List[Dict[str, Any]]] = {sec: [] for sec in SECTORS}
    for s in items:
        sec = s.get("sector") or "Other"
        sector_map.setdefault(sec, []).append(s)

    sectors_out = []
    for sec, sec_stocks in sector_map.items():
        if not sec_stocks:
            continue
        pcts = [x["pct_change"] for x in sec_stocks if x.get("pct_change") is not None]
        avg_pct = round(sum(pcts) / len(pcts), 2) if pcts else 0.0
        sorted_sec = sorted(sec_stocks, key=lambda x: x.get("pct_change") or 0, reverse=True)
        sectors_out.append({
            "sector": sec,
            "stock_count": len(sec_stocks),
            "avg_pct_change": avg_pct,
            "top_performer": sorted_sec[0] if sorted_sec else None,
            "worst_performer": sorted_sec[-1] if sorted_sec else None,
            "stocks": sorted_sec,
        })

    sectors_out.sort(key=lambda x: x["avg_pct_change"], reverse=True)
    return {
        "sectors": sectors_out,
        "fetched_at": explorer.get("fetched_at"),
        "data_source": explorer.get("data_source"),
        "is_delayed": True,
        "is_cached": bool(explorer.get("is_cached", False)),
    }
