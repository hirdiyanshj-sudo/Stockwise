import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import StockChart from "../components/StockChart";
import { formatINR, formatNum } from "../utils/formatters";

export default function TechnicalAnalysisPage() {
  const { exchange } = useAuth();
  const [searchParams] = useSearchParams();
  const [symbol, setSymbol] = useState((searchParams.get("symbol") || "RELIANCE").toUpperCase());
  const [range, setRange] = useState("1Y");
  const [universe, setUniverse] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [overlays, setOverlays] = useState({
    sma20: true,
    sma50: true,
    ema12: false,
    bb: false,
  });

  useEffect(() => {
    api.get(`/market/stocks?exchange=${exchange}`).then((res) => setUniverse(res.stocks || [])).catch(() => {});
  }, [exchange]);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/market/stocks/${symbol}/technicals?range=${range}&exchange=${exchange}`)
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [symbol, range, exchange]);

  const series = data?.series || [];
  const summary = data?.summary || {};
  const sr = data?.support_resistance || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Technical Analysis Studio</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Interactive candlesticks, SMA, EMA, Bollinger Bands, RSI(14), MACD, Volume & Support/Resistance levels.
          </p>
        </div>
        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="input-field w-56 text-xs">
          {universe.map((u) => (
            <option key={u.symbol} value={u.symbol}>{u.symbol} — {u.name.slice(0, 22)}</option>
          ))}
        </select>
      </div>

      {/* Indicator Toggles & Signal Summary */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {[
            { key: "sma20", label: "SMA 20 (Amber)" },
            { key: "sma50", label: "SMA 50 (Purple)" },
            { key: "ema12", label: "EMA 12 (Cyan)" },
            { key: "bb", label: "Bollinger Bands (20, 2)" },
          ].map((o) => (
            <label key={o.key} className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={overlays[o.key]}
                onChange={(e) => setOverlays({ ...overlays, [o.key]: e.target.checked })}
                className="rounded text-emerald-600"
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>

        <div className="text-xs font-medium text-emerald-500">{summary.trend_signal || "Loading..."}</div>
      </div>

      {/* Main Candlestick + Overlay Chart */}
      <div className="card-surface p-5">
        {loading && !series.length ? (
          <div className="h-80 flex items-center justify-center text-xs text-slate-500">Computing technical indicators...</div>
        ) : (
          <StockChart
            candles={series}
            indicators={series}
            range={range}
            onRangeChange={setRange}
            frequency={data?.frequency}
            timestamp={data?.data_timestamp}
            note={data?.note}
            showSMA20={overlays.sma20}
            showSMA50={overlays.sma50}
            showEMA12={overlays.ema12}
            showBB={overlays.bb}
            supportResistance={sr}
            height={400}
          />
        )}
      </div>

      {/* RSI & MACD Subcharts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5 space-y-2">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold">RSI (14) — {formatNum(summary.rsi14)} ({summary.rsi_zone})</h2>
            <span className="text-[11px] text-slate-400">Momentum Oscillator (30 / 70)</span>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series.slice(-120)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#94a3b8" }} minTickGap={25} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="3 3" />
                <ReferenceLine y={30} stroke="#10b981" strokeDasharray="3 3" />
                <Line type="monotone" dataKey="rsi14" name="RSI(14)" stroke="#38bdf8" dot={false} strokeWidth={1.8} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-500">RSI above 70 can signal overbought momentum; below 30 can signal oversold territory.</p>
        </div>

        <div className="card-surface p-5 space-y-2">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold">MACD (12, 26, 9) — {summary.macd_crossover}</h2>
            <span className="text-[11px] text-slate-400">Trend Momentum</span>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series.slice(-120)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#94a3b8" }} minTickGap={25} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                <Bar dataKey="macd_hist" name="Histogram" fill="#64748b" />
                <Line type="monotone" dataKey="macd" name="MACD" stroke="#10b981" dot={false} strokeWidth={1.8} />
                <Line type="monotone" dataKey="macd_signal" name="Signal" stroke="#f59e0b" dot={false} strokeWidth={1.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-500">MACD tracks convergence/divergence between 12-EMA and 26-EMA against a 9-period signal line.</p>
        </div>
      </div>

      {/* Support & Resistance + Indicator Explanations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5 space-y-3">
          <h2 className="text-sm font-bold">Pivot Support & Resistance Levels</h2>
          <div className="grid grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20">R2: {formatINR(sr.r2)}</div>
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20">R1: {formatINR(sr.r1)}</div>
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-navy-850">Pivot: {formatINR(sr.pivot)}</div>
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">S1: {formatINR(sr.s1)}</div>
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">S2: {formatINR(sr.s2)}</div>
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-navy-850">20D High: {formatINR(sr.swing_high_20)}</div>
          </div>
        </div>

        <div className="card-surface p-5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Indicator Reference Guide</h2>
          <p><strong>SMA / EMA:</strong> Smooth price trends; EMA reacts faster to recent prices than SMA.</p>
          <p><strong>Bollinger Bands:</strong> 20-day SMA +/- 2 standard deviations showing volatility expansion/contraction.</p>
          <p><strong>Volume Analysis:</strong> Confirms conviction behind breakouts or reversals.</p>
        </div>
      </div>
    </div>
  );
}
