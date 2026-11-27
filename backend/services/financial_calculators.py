from typing import Any, Dict, List

TAX_FY_PRESETS = {
    "FY 2026-27": {
        "stcg_rate_pct": 20.0,
        "ltcg_rate_pct": 12.5,
        "ltcg_exemption": 125000.0,
        "cess_pct": 4.0,
        "note": "Union Budget 2024 listed equity regime (u/s 111A @ 20% STCG, u/s 112A @ 12.5% LTCG above ₹1,25,000).",
    },
    "FY 2025-26": {
        "stcg_rate_pct": 20.0,
        "ltcg_rate_pct": 12.5,
        "ltcg_exemption": 125000.0,
        "cess_pct": 4.0,
        "note": "Union Budget 2024 listed equity regime (u/s 111A @ 20% STCG, u/s 112A @ 12.5% LTCG above ₹1,25,000).",
    },
    "FY 2024-25 (Post-Jul 2024)": {
        "stcg_rate_pct": 20.0,
        "ltcg_rate_pct": 12.5,
        "ltcg_exemption": 125000.0,
        "cess_pct": 4.0,
        "note": "Transfers on or after 23 July 2024: STCG @ 20%, LTCG @ 12.5% above ₹1,25,000 annual exemption.",
    },
    "FY 2023-24 (Legacy)": {
        "stcg_rate_pct": 15.0,
        "ltcg_rate_pct": 10.0,
        "ltcg_exemption": 100000.0,
        "cess_pct": 4.0,
        "note": "Pre-Budget 2024 listed equity regime: STCG @ 15%, LTCG @ 10% above ₹1,00,000 annual exemption.",
    },
}


def calculate_sip(monthly_investment: float, annual_return_pct: float, years: int) -> Dict[str, Any]:
    if monthly_investment <= 0 or years <= 0 or annual_return_pct < -99:
        raise ValueError("Monthly investment and years must be positive.")
    months = max(1, int(years * 12))
    monthly_rate = (annual_return_pct / 100.0) / 12.0
    invested = monthly_investment * months

    if monthly_rate == 0:
        maturity = invested
    else:
        maturity = monthly_investment * (((1 + monthly_rate) ** months - 1) / monthly_rate) * (1 + monthly_rate)

    yearly_breakdown: List[Dict[str, Any]] = []
    running_val = 0.0
    for y in range(1, years + 1):
        for _ in range(12):
            running_val = (running_val + monthly_investment) * (1 + monthly_rate)
        yr_invested = monthly_investment * 12 * y
        yearly_breakdown.append({
            "year": y,
            "invested": round(yr_invested, 2),
            "estimated_value": round(running_val, 2),
            "estimated_returns": round(running_val - yr_invested, 2),
        })

    return {
        "monthly_investment": round(monthly_investment, 2),
        "annual_return_pct": annual_return_pct,
        "years": years,
        "total_invested": round(invested, 2),
        "estimated_returns": round(maturity - invested, 2),
        "maturity_value": round(maturity, 2),
        "yearly_breakdown": yearly_breakdown,
    }


def calculate_lumpsum(principal: float, annual_return_pct: float, years: int) -> Dict[str, Any]:
    if principal <= 0 or years <= 0 or annual_return_pct < -99:
        raise ValueError("Initial investment and years must be positive.")
    r = annual_return_pct / 100.0
    future_value = principal * ((1 + r) ** years)
    yearly_breakdown = []
    for y in range(1, years + 1):
        val = principal * ((1 + r) ** y)
        yearly_breakdown.append({
            "year": y,
            "invested": round(principal, 2),
            "estimated_value": round(val, 2),
            "estimated_returns": round(val - principal, 2),
        })
    return {
        "initial_investment": round(principal, 2),
        "annual_return_pct": annual_return_pct,
        "years": years,
        "estimated_returns": round(future_value - principal, 2),
        "future_value": round(future_value, 2),
        "yearly_breakdown": yearly_breakdown,
    }


def calculate_cagr(initial_value: float, final_value: float, years: float) -> Dict[str, Any]:
    if initial_value <= 0 or final_value < 0 or years <= 0:
        raise ValueError("Initial value and years must be positive, and final value non-negative.")
    cagr = ((final_value / initial_value) ** (1.0 / years) - 1.0) * 100.0
    absolute_return_pct = ((final_value - initial_value) / initial_value) * 100.0
    return {
        "initial_value": round(initial_value, 2),
        "final_value": round(final_value, 2),
        "years": years,
        "cagr_pct": round(cagr, 2),
        "absolute_return_pct": round(absolute_return_pct, 2),
        "net_gain": round(final_value - initial_value, 2),
    }


def calculate_brokerage(
    buy_price: float,
    sell_price: float,
    quantity: int,
    segment: str = "delivery",
    exchange: str = "NSE",
    brokerage_flat: float = 20.0,
    brokerage_pct: float = 0.0,
    stt_rate_pct: float = None,
    exchange_txn_rate_pct: float = None,
    sebi_rate_pct: float = 0.0001,
    stamp_duty_rate_pct: float = None,
    gst_rate_pct: float = 18.0,
    ipft_rate_pct: float = None,
    dp_charges: float = 0.0,
    financial_year: str = "FY 2026-27",
) -> Dict[str, Any]:
    """
    Configurable Indian equity brokerage & statutory charges estimator.
    All percentages (e.g. 0.1 means 0.1%) can be customized per user broker plan or regulatory update.
    """
    if buy_price < 0 or sell_price < 0 or quantity <= 0:
        raise ValueError("Prices must be non-negative and quantity must be positive.")

    seg = "intraday" if str(segment).lower() == "intraday" else "delivery"
    ex = "BSE" if str(exchange).upper() == "BSE" else "NSE"

    buy_val = buy_price * quantity
    sell_val = sell_price * quantity
    turnover = buy_val + sell_val

    if seg == "delivery":
        default_stt_pct = 0.1  # 0.1% on buy & sell
        default_stamp_pct = 0.015  # 0.015% on buy side
        if brokerage_pct > 0:
            buy_brok = min(brokerage_flat, buy_val * (brokerage_pct / 100.0)) if brokerage_flat > 0 else buy_val * (brokerage_pct / 100.0)
            sell_brok = min(brokerage_flat, sell_val * (brokerage_pct / 100.0)) if brokerage_flat > 0 else sell_val * (brokerage_pct / 100.0)
        else:
            buy_brok = brokerage_flat
            sell_brok = brokerage_flat
    else:
        default_stt_pct = 0.025  # 0.025% on sell side
        default_stamp_pct = 0.003  # 0.003% on buy side
        eff_pct = brokerage_pct if brokerage_pct > 0 else 0.03
        cap = brokerage_flat if brokerage_flat > 0 else 20.0
        buy_brok = min(cap, buy_val * (eff_pct / 100.0))
        sell_brok = min(cap, sell_val * (eff_pct / 100.0))

    stt_pct = stt_rate_pct if stt_rate_pct is not None else default_stt_pct
    stamp_pct = stamp_duty_rate_pct if stamp_duty_rate_pct is not None else default_stamp_pct
    ex_pct = exchange_txn_rate_pct if exchange_txn_rate_pct is not None else (0.00297 if ex == "NSE" else 0.00375)
    ipft_pct = ipft_rate_pct if ipft_rate_pct is not None else (0.0001 if ex == "NSE" else 0.0)

    stt = round((turnover if seg == "delivery" else sell_val) * (stt_pct / 100.0), 2)
    stamp_duty = round(buy_val * (stamp_pct / 100.0), 2)
    total_brokerage = round(buy_brok + sell_brok, 2)
    exchange_txn_charges = round(turnover * (ex_pct / 100.0), 2)
    sebi_charges = round(turnover * (sebi_rate_pct / 100.0), 2)
    ipft = round(turnover * (ipft_pct / 100.0), 2)
    gst = round((total_brokerage + exchange_txn_charges + sebi_charges) * (gst_rate_pct / 100.0), 2)
    dp_val = round(max(0.0, dp_charges), 2) if seg == "delivery" else 0.0

    total_charges = round(total_brokerage + stt + exchange_txn_charges + gst + sebi_charges + stamp_duty + ipft + dp_val, 2)
    gross_pnl = round(sell_val - buy_val, 2)
    net_pnl = round(gross_pnl - total_charges, 2)
    breakeven_points = round(total_charges / quantity, 2) if quantity > 0 else 0.0

    assumptions = [
        f"Applicable Financial Year slab reference: {financial_year}.",
        f"Segment: Equity {seg.title()} on {ex}.",
        f"STT applied at {stt_pct}% on {'buy + sell turnover' if seg == 'delivery' else 'sell-side value'}.",
        f"Exchange transaction charge: {ex_pct}% ({ex}); SEBI fee: {sebi_rate_pct}%; IPFT: {ipft_pct}%.",
        f"Stamp duty: {stamp_pct}% on buy value; GST: {gst_rate_pct}% on brokerage + exchange + SEBI charges.",
    ]
    if dp_val > 0:
        assumptions.append(f"DP (Depository Participant) sell charge included: ₹{dp_val:.2f}.")

    return {
        "financial_year": financial_year,
        "segment": seg,
        "exchange": ex,
        "buy_value": round(buy_val, 2),
        "sell_value": round(sell_val, 2),
        "turnover": round(turnover, 2),
        "brokerage": total_brokerage,
        "stt": stt,
        "exchange_transaction_charges": exchange_txn_charges,
        "sebi_charges": sebi_charges,
        "ipft_charges": ipft,
        "gst": gst,
        "stamp_duty": stamp_duty,
        "dp_charges": dp_val,
        "total_charges": total_charges,
        "gross_pnl": gross_pnl,
        "net_pnl": net_pnl,
        "points_to_breakeven": breakeven_points,
        "assumptions": assumptions,
        "applied_rates": {
            "stt_rate_pct": stt_pct,
            "exchange_txn_rate_pct": ex_pct,
            "sebi_rate_pct": sebi_rate_pct,
            "stamp_duty_rate_pct": stamp_pct,
            "gst_rate_pct": gst_rate_pct,
            "ipft_rate_pct": ipft_pct,
        },
        "disclaimer": "Estimated statutory & brokerage charges based on configurable Indian exchange slabs. Actual broker plans, DP charges, and statutory revisions may differ.",
    }


def calculate_capital_gains_tax(
    stcg_amount: float,
    ltcg_amount: float,
    financial_year: str = "FY 2026-27",
    stcg_rate_pct: float = None,
    ltcg_rate_pct: float = None,
    ltcg_exemption: float = None,
    surcharge_pct: float = 0.0,
    cess_pct: float = None,
) -> Dict[str, Any]:
    """
    Configurable Indian listed equity capital gains tax estimator with FY presets.
    """
    preset = TAX_FY_PRESETS.get(financial_year, TAX_FY_PRESETS["FY 2026-27"])
    stcg_r = float(stcg_rate_pct if stcg_rate_pct is not None else preset["stcg_rate_pct"])
    ltcg_r = float(ltcg_rate_pct if ltcg_rate_pct is not None else preset["ltcg_rate_pct"])
    ltcg_ex = float(ltcg_exemption if ltcg_exemption is not None else preset["ltcg_exemption"])
    cess_r = float(cess_pct if cess_pct is not None else preset["cess_pct"])
    surcharge_r = max(0.0, float(surcharge_pct or 0.0))

    if stcg_r < 0 or ltcg_r < 0 or ltcg_ex < 0 or cess_r < 0:
        raise ValueError("Tax rates and exemptions must be non-negative.")

    taxable_stcg = max(0.0, stcg_amount)
    taxable_ltcg = max(0.0, ltcg_amount - ltcg_ex)

    stcg_tax = taxable_stcg * (stcg_r / 100.0)
    ltcg_tax = taxable_ltcg * (ltcg_r / 100.0)
    base_tax = stcg_tax + ltcg_tax
    surcharge = base_tax * (surcharge_r / 100.0)
    cess = (base_tax + surcharge) * (cess_r / 100.0)
    total_tax = base_tax + surcharge + cess

    total_positive_gains = max(0.0, stcg_amount) + max(0.0, ltcg_amount)
    return {
        "financial_year": financial_year,
        "fy_rule_summary": preset["note"],
        "stcg_gain": round(stcg_amount, 2),
        "ltcg_gain": round(ltcg_amount, 2),
        "ltcg_exemption_applied": round(min(max(0.0, ltcg_amount), ltcg_ex), 2),
        "taxable_stcg": round(taxable_stcg, 2),
        "taxable_ltcg": round(taxable_ltcg, 2),
        "stcg_rate_pct": stcg_r,
        "ltcg_rate_pct": ltcg_r,
        "surcharge_pct": surcharge_r,
        "cess_pct": cess_r,
        "stcg_tax": round(stcg_tax, 2),
        "ltcg_tax": round(ltcg_tax, 2),
        "surcharge_amount": round(surcharge, 2),
        "health_education_cess_4pct": round(cess, 2),
        "total_estimated_tax": round(total_tax, 2),
        "effective_tax_rate_pct": round((total_tax / total_positive_gains) * 100, 2) if total_positive_gains > 0 else 0.0,
        "assumptions": [
            f"Financial Year selected: {financial_year}.",
            f"Listed Indian equity shares held <= 12 months treated as STCG (u/s 111A at {stcg_r}%).",
            f"Listed Indian equity shares held > 12 months treated as LTCG (u/s 112A at {ltcg_r}% above ₹{ltcg_ex:,.0f} annual exemption).",
            f"Surcharge applied: {surcharge_r}%; Health & Education Cess: {cess_r}% on base tax + surcharge.",
            "Assumes STT paid on acquisition & sale; capital loss set-off / grandfathering not automatically modelled.",
        ],
        "disclaimer": "Educational tax estimate only. Consult a qualified Chartered Accountant before filing returns; tax laws, surcharge slabs, and set-off rules vary by individual circumstances.",
    }
