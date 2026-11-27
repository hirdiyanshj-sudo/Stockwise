import React, { useEffect, useRef, useState } from "react";
import { createChart, ColorType } from "lightweight-charts";
import { useAuth } from "../context/AuthContext";
import { formatINR, formatVolume } from "../utils/formatters";

const RANGES = ["1D", "5D", "1M", "6M", "1Y", "5Y", "MAX"];

export default function StockChart({
  candles = [],
  indicators = null,
  range = "1Y",
  onRangeChange,
  chartType: initialChartType = "candlestick",
  frequency = "Daily",
  timestamp = null,
  note = null,
  showSMA20 = false,
  showSMA50 = false,
  showEMA12 = false,
  showBB = false,
  supportResistance = null,
  height = 380,
}) {
  const { theme } = useAuth();
  const [chartType, setChartType] = useState(initialChartType);
  const [hoverData, setHoverData] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !candles.length) return;

    const isDark = theme === "dark";
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#0a0f1e" : "#ffffff" },
        textColor: isDark ? "#94a3b8" : "#475569",
      },
      grid: {
        vertLines: { color: isDark ? "rgba(30, 41, 59, 0.55)" : "rgba(226, 232, 240, 0.8)" },
        horzLines: { color: isDark ? "rgba(30, 41, 59, 0.55)" : "rgba(226, 232, 240, 0.8)" },
      },
      rightPriceScale: { borderColor: isDark ? "#1e293b" : "#cbd5e1" },
      timeScale: {
        borderColor: isDark ? "#1e293b" : "#cbd5e1",
        timeVisible: range === "1D" || range === "5D",
      },
      crosshair: { mode: 1 },
    });

    const isIntraday = range === "1D" || range === "5D";
    const toTime = (c) => (isIntraday ? c.timestamp : c.time);

    let mainSeries;
    if (chartType === "candlestick") {
      mainSeries = chart.addCandlestickSeries({
        upColor: "#10b981",
        downColor: "#ef4444",
        borderVisible: false,
        wickUpColor: "#10b981",
        wickDownColor: "#ef4444",
      });
      mainSeries.setData(
        candles.map((c) => ({
          time: toTime(c),
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    } else if (chartType === "area") {
      mainSeries = chart.addAreaSeries({
        lineColor: "#10b981",
        topColor: "rgba(16, 185, 129, 0.32)",
        bottomColor: "rgba(16, 185, 129, 0.02)",
        lineWidth: 2,
      });
      mainSeries.setData(candles.map((c) => ({ time: toTime(c), value: c.close })));
    } else {
      mainSeries = chart.addLineSeries({
        color: "#38bdf8",
        lineWidth: 2,
      });
      mainSeries.setData(candles.map((c) => ({ time: toTime(c), value: c.close })));
    }

    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      candles.map((c) => ({
        time: toTime(c),
        value: c.volume || 0,
        color: c.close >= c.open ? "rgba(16, 185, 129, 0.35)" : "rgba(239, 68, 68, 0.35)",
      }))
    );

    const addOverlayLine = (field, color, title) => {
      if (!indicators) return;
      const pts = indicators
        .filter((x) => x[field] !== null && x[field] !== undefined)
        .map((x) => ({ time: isIntraday ? x.timestamp : x.time, value: x[field] }));
      if (!pts.length) return;
      const line = chart.addLineSeries({ color, lineWidth: 1.5, title, priceLineVisible: false });
      line.setData(pts);
    };

    if (showSMA20) addOverlayLine("sma20", "#f59e0b", "SMA 20");
    if (showSMA50) addOverlayLine("sma50", "#8b5cf6", "SMA 50");
    if (showEMA12) addOverlayLine("ema12", "#06b6d4", "EMA 12");
    if (showBB) {
      addOverlayLine("bb_upper", "#94a3b8", "BB Upper");
      addOverlayLine("bb_lower", "#94a3b8", "BB Lower");
    }

    if (supportResistance && mainSeries) {
      if (supportResistance.r1) {
        mainSeries.createPriceLine({ price: supportResistance.r1, color: "#ef4444", lineWidth: 1, lineStyle: 2, title: "R1" });
      }
      if (supportResistance.s1) {
        mainSeries.createPriceLine({ price: supportResistance.s1, color: "#10b981", lineWidth: 1, lineStyle: 2, title: "S1" });
      }
    }

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoverData(null);
        return;
      }
      const match = candles.find((c) => (isIntraday ? c.timestamp : c.time) === param.time);
      if (match) setHoverData(match);
    });

    const handleResize = () => {
      if (el) chart.applyOptions({ width: el.clientWidth });
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, [candles, indicators, chartType, range, theme, showSMA20, showSMA50, showEMA12, showBB, supportResistance, height]);

  const latest = hoverData || candles[candles.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-850 p-1 rounded-lg">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => onRangeChange && onRangeChange(r)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                range === r
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-850 p-1 rounded-lg">
          {[
            { id: "candlestick", label: "Candles" },
            { id: "line", label: "Line" },
            { id: "area", label: "Area" },
          ].map((ct) => (
            <button
              key={ct.id}
              onClick={() => setChartType(ct.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                chartType === ct.id
                  ? "bg-slate-900 dark:bg-slate-700 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {ct.label}
            </button>
          ))}
        </div>
      </div>

      {latest && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-navy-850/70 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
          <span className="font-semibold text-slate-800 dark:text-slate-200">{latest.time}</span>
          <span>O: {formatINR(latest.open)}</span>
          <span>H: {formatINR(latest.high)}</span>
          <span>L: {formatINR(latest.low)}</span>
          <span>C: {formatINR(latest.close)}</span>
          <span>Vol: {formatVolume(latest.volume)}</span>
          <span className="ml-auto text-[11px] text-amber-500">
            {frequency} | Latest: {timestamp || "N/A"} (yfinance delayed)
          </span>
        </div>
      )}

      {note && (
        <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
          {note}
        </p>
      )}

      {candles.length ? (
        <div ref={containerRef} className="w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800" />
      ) : (
        <div className="h-[300px] flex items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
          No historical price candles available for this timeframe.
        </div>
      )}
    </div>
  );
}
