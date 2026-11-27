import re
from typing import Any, Dict, List, Optional

import requests

from config import Config
from models import Portfolio, PortfolioHolding, Stock
from services.market_data import fetch_stock_fundamentals, fetch_stock_history
from services.news_ipo_fiidii import fetch_market_news
from services.technicals import compute_technical_indicators

EDUCATIONAL_CONCEPTS = {
    "p/e": (
        "**Price-to-Earnings (P/E) Ratio** measures how much investors pay for ₹1 of a company's annual earnings (`Market Price / EPS`).\n\n"
        "- **High P/E**: Can indicate high growth expectations OR overvaluation if earnings fail to keep pace.\n"
        "- **Low P/E**: Can indicate undervaluation OR cyclical/structural business challenges.\n"
        "- **Important**: Never judge a stock as undervalued on P/E alone — always compare against sector peers, ROE, debt, and earnings growth."
    ),
    "roe": (
        "**Return on Equity (ROE)** = `(Net Profit / Shareholders' Equity) × 100`. It shows how efficiently a company generates profits from shareholders' capital. "
        "In India, consistent ROE above 15–18% without excessive debt is often studied as a sign of business quality."
    ),
    "roce": (
        "**Return on Capital Employed (ROCE)** = `(EBIT / Capital Employed) × 100`, where Capital Employed = Equity + Debt. "
        "ROCE is useful for capital-intensive sectors (auto, metals, infra) because it accounts for debt as well as equity."
    ),
    "nse and bse": (
        "**NSE vs BSE**:\n"
        "- **BSE (Bombay Stock Exchange)**: Established in 1875, Asia's oldest stock exchange; benchmark index is **SENSEX** (30 large companies).\n"
        "- **NSE (National Stock Exchange)**: Established in 1992, India's largest exchange by equity & derivatives trading volume; benchmark index is **NIFTY 50** (50 large companies).\n"
        "- Many Indian companies are listed on both exchanges (e.g., RELIANCE.NS on NSE and 500325 / RELIANCE.BO on BSE)."
    ),
    "small-cap": (
        "**Risks of Small-Cap Stocks**:\n"
        "1. **Higher Volatility**: Sharper drawdowns during market corrections.\n"
        "2. **Liquidity Risk**: Lower daily traded volumes can cause wider bid-ask spreads.\n"
        "3. **Business & Governance Risk**: Smaller balance sheets are more vulnerable to economic slowdowns, credit tightening, or customer concentration.\n"
        "4. **Valuation Risk**: Rapid rallies can push valuations ahead of fundamentals."
    ),
    "diversification": (
        "**Portfolio Diversification** spreads investments across uncorrelated sectors (Banking, IT, FMCG, Pharma, Energy), market caps, and asset classes so a downturn in one industry does not disproportionately damage overall wealth. "
        "Over-concentrating (>25–30% in a single stock or >40% in one sector) increases idiosyncratic risk."
    ),
    "rsi": (
        "**RSI (Relative Strength Index)** is a momentum oscillator (0–100, typically 14 periods). Readings above 70 suggest potentially overbought conditions, while below 30 suggest potentially oversold conditions — best combined with trend and fundamental context."
    ),
    "macd": (
        "**MACD (Moving Average Convergence Divergence)** tracks the difference between 12-period and 26-period EMAs alongside a 9-period Signal line to spot momentum shifts."
    ),
    "sip": (
        "**SIP (Systematic Investment Plan)** invests a fixed amount at regular intervals (e.g. monthly), enabling rupee-cost averaging across market highs and lows and harnessing compounding over long horizons."
    ),
}


def _find_mentioned_stocks(query: str) -> List[Stock]:
    q_upper = query.upper()
    q_lower = query.lower()
    all_stocks = Stock.query.all()
    matched: List[Stock] = []
    for st in all_stocks:
        # Match exact symbol token or significant part of company name
        if re.search(rf"\b{re.escape(st.symbol)}\b", q_upper):
            matched.append(st)
            continue
        short_name = st.name.lower().replace(" limited", "").replace(" india", "").strip()
        if len(short_name) >= 4 and short_name in q_lower:
            matched.append(st)
            continue
        # Common aliases
        aliases = {
            "RELIANCE": ["reliance", "ril"],
            "TCS": ["tcs", "tata consultancy"],
            "INFY": ["infosys", "infy"],
            "HDFCBANK": ["hdfc bank", "hdfcbank"],
            "ICICIBANK": ["icici bank", "icicibank"],
            "SBIN": ["sbi", "state bank"],
            "TATAMOTORS": ["tata motors"],
            "BHARTIARTL": ["airtel", "bharti airtel"],
            "LT": ["larsen", "l&t"],
            "ASIANPAINT": ["asian paints", "asianpaint"],
            "ADANIENT": ["adani enterprises", "adanient"],
            "MARUTI": ["maruti", "maruti suzuki"],
            "HCLTECH": ["hcl tech", "hcltech"],
            "BAJFINANCE": ["bajaj finance"],
            "HINDUNILVR": ["hul", "hindustan unilever"],
        }
        for alias in aliases.get(st.symbol, []):
            if alias in q_lower:
                matched.append(st)
                break
    return matched[:4]


def _format_stock_report(f: Dict[str, Any], tech: Optional[Dict[str, Any]] = None) -> str:
    def fmt(v, suffix=""):
        return f"{v}{suffix}" if v is not None else "N/A"

    lines = [
        f"### Educational Research Snapshot: {f['name']} ({f['symbol']})",
        f"**Exchange / Sector:** {f['exchange']} | {f['sector']} ({f.get('cap_category', 'N/A')})",
        f"**Latest Available Price:** ₹{fmt(f.get('price'))} ({fmt(f.get('pct_change'), '%')}) | **Data Date:** {f.get('data_timestamp') or f.get('fetched_at')} ({f.get('data_source')})",
        "",
        "**Key Fundamentals:**",
        f"- Market Cap: ₹{fmt(f.get('market_cap_cr'), ' Cr')}",
        f"- Trailing P/E: {fmt(f.get('pe_ratio'), 'x')} | Forward P/E: {fmt(f.get('forward_pe'), 'x')} | P/B: {fmt(f.get('pb_ratio'), 'x')}",
        f"- EPS: ₹{fmt(f.get('eps'))} | ROE: {fmt(f.get('roe'), '%')} | ROCE: {fmt(f.get('roce'), '%')}",
        f"- Debt-to-Equity: {fmt(f.get('debt_to_equity'))} | Current Ratio: {fmt(f.get('current_ratio'))}",
        f"- Operating Margin: {fmt(f.get('operating_margin'), '%')} | Profit Margin: {fmt(f.get('profit_margin'), '%')}",
        f"- Revenue Growth: {fmt(f.get('revenue_growth'), '%')} | Dividend Yield: {fmt(f.get('dividend_yield'), '%')}",
    ]
    if tech and tech.get("summary"):
        s = tech["summary"]
        lines.extend([
            "",
            "**Technical Context (1Y Daily):**",
            f"- Trend: {s.get('trend_signal')} | RSI(14): {fmt(s.get('rsi14'))} ({s.get('rsi_zone')}) | MACD: {s.get('macd_crossover')}",
        ])
    analysis = f.get("analysis", {})
    if analysis.get("strengths"):
        lines.append("\n**Observed Strengths:** " + " ".join(analysis["strengths"][:3]))
    if analysis.get("weaknesses"):
        lines.append("\n**Potential Watchpoints:** " + " ".join(analysis["weaknesses"][:3]))
    if analysis.get("risks"):
        lines.append("\n**Key Risks:** " + " ".join(analysis["risks"][:3]))

    lines.append("\n*Educational Note: This summary uses delayed/historical market data and does not constitute a buy/sell recommendation or guarantee future returns.*")
    return "\n".join(lines)


def _rule_based_response(query: str, user_id: Optional[int], stocks: List[Stock]) -> Dict[str, Any]:
    q_lower = query.lower()

    # 1. Compare 2+ companies
    if ("compare" in q_lower or "vs" in q_lower or "versus" in q_lower) and len(stocks) >= 2:
        data = [fetch_stock_fundamentals(s.symbol, include_statements=False) for s in stocks[:4]]
        lines = ["### Educational Company Comparison", ""]
        headers = ["Metric"] + [d["symbol"] for d in data]
        lines.append("| " + " | ".join(headers) + " |")
        lines.append("| " + " | ".join(["---"] * len(headers)) + " |")
        metrics = [
            ("Price (₹)", "price", ""),
            ("Market Cap (₹ Cr)", "market_cap_cr", ""),
            ("P/E Ratio", "pe_ratio", "x"),
            ("EPS (₹)", "eps", ""),
            ("ROE (%)", "roe", "%"),
            ("Debt/Equity", "debt_to_equity", ""),
            ("Op. Margin (%)", "operating_margin", "%"),
            ("Rev. Growth (%)", "revenue_growth", "%"),
            ("Div. Yield (%)", "dividend_yield", "%"),
        ]
        for label, key, suf in metrics:
            row = [label] + [f"{d.get(key)}{suf}" if d.get(key) is not None else "N/A" for d in data]
            lines.append("| " + " | ".join(row) + " |")
        dates = ", ".join(f"{d['symbol']}: {d.get('data_timestamp') or 'N/A'}" for d in data)
        lines.append(f"\n**Data Dates:** {dates} (Source: yfinance)")
        lines.append("\n*Educational Comparison Only — evaluate business moats, governance, and risk tolerance before investing.*")
        return {"answer": "\n".join(lines), "mode": "rule-based", "stocks_referenced": [d["symbol"] for d in data]}

    # 2. Portfolio diversification check
    if "portfolio" in q_lower and ("diversif" in q_lower or "check" in q_lower or "analy" in q_lower):
        if not user_id:
            return {
                "answer": "Please sign in to your account and add holdings in **My Portfolio** so I can inspect your actual sector and stock concentration. In general, a well-diversified Indian equity portfolio avoids putting >25% in one stock or >35–40% in a single sector.\n\n" + EDUCATIONAL_CONCEPTS["diversification"],
                "mode": "rule-based",
                "stocks_referenced": [],
            }
        port = Portfolio.query.filter_by(user_id=user_id).first()
        holdings = PortfolioHolding.query.filter(PortfolioHolding.portfolio_id == port.id, PortfolioHolding.quantity > 0).all() if port else []
        if not holdings:
            return {
                "answer": "Your portfolio currently has no active holdings. Add buy transactions in **My Portfolio** to receive a tailored diversification breakdown!",
                "mode": "rule-based",
                "stocks_referenced": [],
            }
        sector_totals: Dict[str, float] = {}
        total_inv = sum(h.total_invested for h in holdings) or 1.0
        for h in holdings:
            sec = h.stock.sector if h.stock else "Other"
            sector_totals[sec] = sector_totals.get(sec, 0.0) + h.total_invested
        lines = [f"### Portfolio Diversification Check ({len(holdings)} active holdings)", ""]
        for sec, amt in sorted(sector_totals.items(), key=lambda x: x[1], reverse=True):
            pct = round((amt / total_inv) * 100, 1)
            flag = " *(High concentration)*" if pct > 35 else ""
            lines.append(f"- **{sec}:** {pct}% of invested capital{flag}")
        if len(sector_totals) < 3:
            lines.append("\n**Observation:** Your holdings are concentrated in fewer than 3 sectors. Consider exploring defensive or uncorrelated sectors for educational diversification.")
        else:
            lines.append("\n**Observation:** You have exposure across multiple sectors. Continue monitoring individual stock weights and debt profiles.")
        lines.append("\n*Educational portfolio observation only — not certified financial advice.*")
        return {"answer": "\n".join(lines), "mode": "rule-based", "stocks_referenced": [h.stock.symbol for h in holdings if h.stock]}

    # 3. Single stock analysis
    if len(stocks) == 1:
        st = stocks[0]
        f = fetch_stock_fundamentals(st.symbol, include_statements=False)
        hist = fetch_stock_history(st.symbol, "1Y")
        tech = compute_technical_indicators(hist.get("candles", [])) if hist.get("candles") else None
        return {
            "answer": _format_stock_report(f, tech),
            "mode": "rule-based",
            "stocks_referenced": [st.symbol],
        }

    # 4. Market news summary
    if "news" in q_lower or "headline" in q_lower:
        news = fetch_market_news(limit=5)
        articles = news.get("articles", [])
        if not articles:
            return {"answer": "No recent market news headlines could be retrieved right now.", "mode": "rule-based", "stocks_referenced": []}
        lines = [f"### Recent Indian Market News Summary (Fetched {news.get('fetched_at')})", ""]
        for a in articles:
            lines.append(f"- **{a['title']}** *({a['publisher']} — {a['category']})*")
        lines.append("\n*Headlines sourced from public financial RSS feeds.*")
        return {"answer": "\n".join(lines), "mode": "rule-based", "stocks_referenced": []}

    # 5. Concept lookup
    for key, explanation in EDUCATIONAL_CONCEPTS.items():
        if key in q_lower or (key == "nse and bse" and ("nse" in q_lower or "bse" in q_lower)) or (key == "p/e" and "pe ratio" in q_lower):
            return {"answer": explanation + "\n\n*Educational content — not investment advice.*", "mode": "rule-based", "stocks_referenced": []}

    return {
        "answer": (
            "I am **StockWise AI** (running in built-in rule-based educational mode). You can ask me:\n"
            "- **Company Analysis**: e.g. *\"Analyse Reliance Industries\"* or *\"Analyse HDFCBANK\"*\n"
            "- **Comparisons**: e.g. *\"Compare TCS and Infosys\"*\n"
            "- **Financial Concepts**: e.g. *\"What does a high P/E ratio mean?\"*, *\"Explain NSE and BSE\"*, *\"Risks of small-cap stocks\"*\n"
            "- **Portfolio Check**: e.g. *\"Is my portfolio diversified?\"*\n"
            "- **Market News**: e.g. *\"Summarise available market news\"*"
        ),
        "mode": "rule-based",
        "stocks_referenced": [],
    }


def ask_stockwise_ai(query: str, user_id: Optional[int] = None, history: Optional[List[Dict[str, str]]] = None) -> Dict[str, Any]:
    mentioned_stocks = _find_mentioned_stocks(query)

    # If no LLM API key configured, immediately use the comprehensive rule-based assistant
    if not Config.LLM_API_KEY:
        return _rule_based_response(query, user_id, mentioned_stocks)

    # Build grounded context from real available data for the LLM
    context_parts = []
    for st in mentioned_stocks[:3]:
        f = fetch_stock_fundamentals(st.symbol, include_statements=False)
        context_parts.append(
            f"Stock {f['symbol']} ({f['name']}), Sector: {f['sector']}, Price: ₹{f.get('price')}, "
            f"Change: {f.get('pct_change')}%, MCap: ₹{f.get('market_cap_cr')} Cr, P/E: {f.get('pe_ratio')}, "
            f"ROE: {f.get('roe')}%, D/E: {f.get('debt_to_equity')}, DivYield: {f.get('dividend_yield')}%, "
            f"Data Date: {f.get('data_timestamp')} (yfinance)."
        )

    if "news" in query.lower():
        news = fetch_market_news(limit=5)
        for a in news.get("articles", []):
            context_parts.append(f"News ({a['publisher']}): {a['title']}")

    system_prompt = (
        "You are StockWise AI, an educational Indian stock market (NSE/BSE) research assistant. "
        "Rules: 1) Always state the data date/source when citing numbers. 2) Never fabricate prices or ratios; say N/A if unknown. "
        "3) Never promise returns or issue guaranteed buy/sell calls. 4) Include a concise educational disclaimer.\n\n"
        + ("Available Data Context:\n" + "\n".join(context_parts) if context_parts else "No specific ticker data attached.")
    )

    try:
        provider = Config.AI_PROVIDER
        if provider == "gemini":
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{Config.LLM_MODEL or 'gemini-2.0-flash'}:generateContent?key={Config.LLM_API_KEY}"
            resp = requests.post(
                url,
                json={"contents": [{"parts": [{"text": f"{system_prompt}\n\nUser Question: {query}"}]}]},
                timeout=20,
            )
            if resp.status_code == 200:
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                return {"answer": text, "mode": "llm-gemini", "stocks_referenced": [s.symbol for s in mentioned_stocks]}
        else:
            base = Config.LLM_API_BASE or (
                "https://api.groq.com/openai/v1" if provider == "groq"
                else ("https://openrouter.ai/api/v1" if provider == "openrouter" else "https://api.openai.com/v1")
            )
            msgs = [{"role": "system", "content": system_prompt}]
            if history:
                msgs.extend(history[-6:])
            msgs.append({"role": "user", "content": query})
            resp = requests.post(
                f"{base.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {Config.LLM_API_KEY}", "Content-Type": "application/json"},
                json={"model": Config.LLM_MODEL or "gpt-4o-mini", "messages": msgs, "temperature": 0.3},
                timeout=20,
            )
            if resp.status_code == 200:
                text = resp.json()["choices"][0]["message"]["content"]
                return {"answer": text, "mode": f"llm-{provider}", "stocks_referenced": [s.symbol for s in mentioned_stocks]}
    except Exception:
        pass

    # Fallback gracefully if LLM API call fails
    fb = _rule_based_response(query, user_id, mentioned_stocks)
    fb["fallback_note"] = "External LLM endpoint unreachable; answered using rule-based educational engine."
    return fb
