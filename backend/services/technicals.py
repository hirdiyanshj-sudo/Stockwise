from typing import Any, Dict, List
import numpy as np
import pandas as pd


def compute_technical_indicators(candles: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not candles:
        return {"series": [], "summary": {}, "support_resistance": {}}

    df = pd.DataFrame(candles)
    for col in ("open", "high", "low", "close", "volume"):
        df[col] = pd.to_numeric(df[col], errors="coerce")

    close = df["close"]
    high = df["high"]
    low = df["low"]

    # Simple Moving Averages
    df["sma20"] = close.rolling(window=20).mean()
    df["sma50"] = close.rolling(window=50).mean()
    df["sma200"] = close.rolling(window=200).mean()

    # Exponential Moving Averages
    df["ema12"] = close.ewm(span=12, adjust=False).mean()
    df["ema26"] = close.ewm(span=26, adjust=False).mean()
    df["ema50"] = close.ewm(span=50, adjust=False).mean()

    # MACD
    df["macd"] = df["ema12"] - df["ema26"]
    df["macd_signal"] = df["macd"].ewm(span=9, adjust=False).mean()
    df["macd_hist"] = df["macd"] - df["macd_signal"]

    # RSI (14)
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    df["rsi14"] = 100 - (100 / (1 + rs))

    # Bollinger Bands (20, 2)
    bb_mid = close.rolling(window=20).mean()
    bb_std = close.rolling(window=20).std()
    df["bb_upper"] = bb_mid + (2 * bb_std)
    df["bb_middle"] = bb_mid
    df["bb_lower"] = bb_mid - (2 * bb_std)

    # Volume 20 SMA
    df["vol_sma20"] = df["volume"].rolling(window=20).mean()

    # Support & Resistance (Classic Pivot Points + recent 20-bar / 60-bar swing levels)
    recent_20 = df.tail(20)
    recent_60 = df.tail(60)
    last = df.iloc[-1]
    pivot = (last["high"] + last["low"] + last["close"]) / 3.0
    r1 = 2 * pivot - last["low"]
    s1 = 2 * pivot - last["high"]
    r2 = pivot + (last["high"] - last["low"])
    s2 = pivot - (last["high"] - last["low"])

    def _clean(v):
        if v is None or pd.isna(v):
            return None
        return round(float(v), 2)

    series = []
    for _, row in df.iterrows():
        series.append({
            "time": row["time"],
            "timestamp": int(row["timestamp"]),
            "open": _clean(row["open"]),
            "high": _clean(row["high"]),
            "low": _clean(row["low"]),
            "close": _clean(row["close"]),
            "volume": int(row["volume"]) if not pd.isna(row["volume"]) else 0,
            "sma20": _clean(row["sma20"]),
            "sma50": _clean(row["sma50"]),
            "sma200": _clean(row["sma200"]),
            "ema12": _clean(row["ema12"]),
            "ema26": _clean(row["ema26"]),
            "ema50": _clean(row["ema50"]),
            "rsi14": _clean(row["rsi14"]),
            "macd": _clean(row["macd"]),
            "macd_signal": _clean(row["macd_signal"]),
            "macd_hist": _clean(row["macd_hist"]),
            "bb_upper": _clean(row["bb_upper"]),
            "bb_middle": _clean(row["bb_middle"]),
            "bb_lower": _clean(row["bb_lower"]),
            "vol_sma20": _clean(row["vol_sma20"]),
        })

    latest_rsi = _clean(last["rsi14"])
    latest_macd = _clean(last["macd"])
    latest_sig = _clean(last["macd_signal"])
    latest_sma20 = _clean(last["sma20"])
    latest_sma50 = _clean(last["sma50"])
    latest_close = _clean(last["close"])

    rsi_zone = "Neutral"
    if latest_rsi is not None:
        if latest_rsi >= 70:
            rsi_zone = "Overbought (>=70)"
        elif latest_rsi <= 30:
            rsi_zone = "Oversold (<=30)"

    trend_signal = "Neutral"
    if latest_close and latest_sma20 and latest_sma50:
        if latest_close > latest_sma20 > latest_sma50:
            trend_signal = "Bullish Alignment (Price > SMA20 > SMA50)"
        elif latest_close < latest_sma20 < latest_sma50:
            trend_signal = "Bearish Alignment (Price < SMA20 < SMA50)"

    return {
        "series": series,
        "summary": {
            "latest_close": latest_close,
            "rsi14": latest_rsi,
            "rsi_zone": rsi_zone,
            "macd": latest_macd,
            "macd_signal": latest_sig,
            "macd_crossover": "Bullish (MACD > Signal)" if (latest_macd is not None and latest_sig is not None and latest_macd > latest_sig) else "Bearish (MACD <= Signal)",
            "sma20": latest_sma20,
            "sma50": latest_sma50,
            "sma200": _clean(last["sma200"]),
            "ema12": _clean(last["ema12"]),
            "ema26": _clean(last["ema26"]),
            "bb_upper": _clean(last["bb_upper"]),
            "bb_lower": _clean(last["bb_lower"]),
            "trend_signal": trend_signal,
        },
        "support_resistance": {
            "pivot": _clean(pivot),
            "r1": _clean(r1),
            "r2": _clean(r2),
            "s1": _clean(s1),
            "s2": _clean(s2),
            "swing_high_20": _clean(recent_20["high"].max()),
            "swing_low_20": _clean(recent_20["low"].min()),
            "swing_high_60": _clean(recent_60["high"].max()),
            "swing_low_60": _clean(recent_60["low"].min()),
        },
    }
