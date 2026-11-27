from typing import Any, Dict, List


def score_stock_educationally(stock: Dict[str, Any]) -> Dict[str, Any]:
    """
    Rule-based transparent educational scoring engine.
    Computes Fundamental Score (0-100) and Risk Score (0-100, higher = riskier),
    assigns transparent educational categories, and attaches mandatory risk warning.
    """
    roe = stock.get("roe")
    roce = stock.get("roce")
    pe = stock.get("pe_ratio")
    pb = stock.get("pb_ratio")
    de = stock.get("debt_to_equity")
    rev_g = stock.get("revenue_growth")
    prof_g = stock.get("profit_growth")
    div_y = stock.get("dividend_yield")
    op_m = stock.get("operating_margin")
    beta = stock.get("beta")
    cap = stock.get("cap_category", "Unknown")

    # Fundamental score components (weighted average of available metrics)
    score_points = 0.0
    max_points = 0.0
    reasons = []

    if roe is not None:
        max_points += 25
        if roe >= 20:
            score_points += 25
            reasons.append(f"ROE {roe}% (>=20% quality benchmark)")
        elif roe >= 15:
            score_points += 20
            reasons.append(f"ROE {roe}% (healthy 15-20%)")
        elif roe >= 10:
            score_points += 13
        else:
            score_points += 6

    if de is not None:
        max_points += 20
        if de <= 0.25:
            score_points += 20
            reasons.append(f"Low Debt/Equity ({de})")
        elif de <= 0.7:
            score_points += 15
        elif de <= 1.2:
            score_points += 9
        else:
            score_points += 4

    if rev_g is not None:
        max_points += 20
        if rev_g >= 15:
            score_points += 20
            reasons.append(f"Strong Revenue Growth ({rev_g}%)")
        elif rev_g >= 8:
            score_points += 14
        elif rev_g >= 0:
            score_points += 8
        else:
            score_points += 3

    if op_m is not None:
        max_points += 15
        if op_m >= 20:
            score_points += 15
        elif op_m >= 12:
            score_points += 11
        elif op_m >= 5:
            score_points += 7
        else:
            score_points += 3

    if prof_g is not None:
        max_points += 10
        if prof_g >= 15:
            score_points += 10
        elif prof_g >= 5:
            score_points += 7
        elif prof_g >= 0:
            score_points += 4
        else:
            score_points += 1

    if div_y is not None:
        max_points += 10
        if div_y >= 2.0:
            score_points += 10
        elif div_y >= 1.0:
            score_points += 7
        elif div_y > 0:
            score_points += 4

    fundamental_score = round((score_points / max_points) * 100) if max_points > 0 else None

    # Risk score (higher = higher risk)
    risk_pts = 30.0  # baseline equity market risk
    risk_notes = []
    if cap == "Small Cap":
        risk_pts += 22
        risk_notes.append("Small-cap liquidity and earnings cyclicality risk")
    elif cap == "Mid Cap":
        risk_pts += 12
        risk_notes.append("Mid-cap volatility exposure")

    if beta is not None:
        if beta > 1.35:
            risk_pts += 20
            risk_notes.append(f"High Beta ({beta}) vs NIFTY")
        elif beta > 1.1:
            risk_pts += 10
        elif beta < 0.85:
            risk_pts -= 5

    if de is not None and de > 1.0:
        risk_pts += 15
        risk_notes.append(f"Elevated leverage (D/E {de})")
    if pe is not None and pe > 50:
        risk_pts += 15
        risk_notes.append(f"High valuation multiple (P/E {pe}x)")
    if rev_g is not None and rev_g < 0:
        risk_pts += 10
        risk_notes.append(f"Negative recent revenue growth ({rev_g}%)")

    risk_score = max(10, min(95, round(risk_pts)))

    # Educational Categories
    categories: List[str] = []
    if fundamental_score is not None and fundamental_score >= 72:
        categories.append("Strong Fundamentals")
    if (rev_g is not None and rev_g >= 15) or (prof_g is not None and prof_g >= 18):
        categories.append("High Growth")
    if div_y is not None and div_y >= 1.8:
        categories.append("Dividend-Focused")
    if de is not None and de <= 0.3:
        categories.append("Low Debt")
    if pe is not None and pe >= 45:
        categories.append("High Valuation Risk")
    if (beta is not None and beta >= 1.25) or cap == "Small Cap":
        categories.append("High Volatility")
    if not categories:
        categories.append("Balanced / Watch")

    valuation_text = (
        f"P/E: {pe}x" if pe is not None else "P/E: N/A"
    ) + (f", P/B: {pb}x" if pb is not None else ", P/B: N/A")

    growth_text = (
        f"Revenue Growth: {rev_g}%" if rev_g is not None else "Revenue Growth: N/A"
    ) + (f", Profit Growth: {prof_g}%" if prof_g is not None else ", Profit Growth: N/A")

    health_text = (
        f"ROE: {roe}%" if roe is not None else "ROE: N/A"
    ) + (f", ROCE: {roce}%" if roce is not None else ", ROCE: N/A") + (
        f", D/E: {de}" if de is not None else ", D/E: N/A"
    )

    summary = (
        f"{stock.get('name')} ({stock.get('symbol')}) operates in {stock.get('sector')}. "
        + ("Key positives: " + "; ".join(reasons[:3]) + ". " if reasons else "Limited fundamental ratios available from feed. ")
        + ("Key watchpoints: " + "; ".join(risk_notes[:2]) + "." if risk_notes else "Standard equity market risks apply.")
    )

    return {
        "symbol": stock.get("symbol"),
        "name": stock.get("name"),
        "sector": stock.get("sector"),
        "cap_category": cap,
        "price": stock.get("price"),
        "pct_change": stock.get("pct_change"),
        "categories": categories,
        "fundamental_score": fundamental_score,
        "risk_score": risk_score,
        "summary": summary,
        "valuation_info": valuation_text,
        "growth_info": growth_text,
        "financial_health": health_text,
        "potential_risks": risk_notes or ["General market volatility, sector headwinds, and macroeconomic uncertainty."],
        "data_timestamp": stock.get("data_timestamp") or stock.get("fetched_at"),
        "methodology": {
            "fundamental_score": "Weighted composite of ROE (25%), Debt/Equity (20%), Revenue Growth (20%), Operating Margin (15%), Profit Growth (10%), and Dividend Yield (10%) normalized across available metrics.",
            "risk_score": "Baseline equity risk (30) adjusted for Market Cap tier, Beta volatility, Leverage (D/E > 1.0), High P/E (>50x), and Negative Revenue Growth.",
        },
        "risk_warning": "Educational classification only — NOT certified investment advice. Equity investments carry market risk.",
    }
