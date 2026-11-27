import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Newspaper,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import DataBadge, { QuoteStatusPill } from "../components/DataBadge";
import { formatINR, formatNum, formatPct, formatVolume } from "../utils/formatters";

export default function DashboardPage({ mode = "dashboard" }) {
  const { exchange } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("gainers");

  const loadData = async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get(`/market/dashboard?exchange=${exchange}${forceRefresh ? "&refresh=true" : ""}`);
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load market dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [exchange]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="card-surface p-4 h-32 animate-pulse bg-slate-200/50 dark:bg-navy-900" />
          ))}
        </div>
        <div className="card-surface h-72 animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card-surface p-6 text-center space-y-3">
        <p className="text-red-500 text-sm">{error}</p>
        <button onClick={() => loadData(true)} className="btn-primary text-xs">
          Retry
        </button>
      </div>
    );
  }

  const indices = data?.indices || [];
  const marketStatus = data?.market_status || {};
  const overview = data?.market_overview || {};
  const sectors = data?.sectors || [];
  const news = data?.recent_news || [];

  const tabRows =
    activeTab === "gainers"
      ? data?.top_gainers || []
      : activeTab === "losers"
      ? data?.top_losers || []
      : activeTab === "active"
      ? data?.most_active || []
      : data?.trending || [];

  return (
    <div className="space-y-6">
      {/* Header & Market Status */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            {mode === "overview" ? "Indian Market Overview" : "StockWise India Dashboard"}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                marketStatus.status === "OPEN"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : marketStatus.status === "PRE_OPEN"
                  ? "bg-amber-500/15 text-amber-500"
                  : "bg-slate-500/15 text-slate-400"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${marketStatus.status === "OPEN" ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
              Market {marketStatus.status || "CLOSED"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{marketStatus.reason}</span>
            <span className="text-xs text-slate-400">• {marketStatus.ist_time}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DataBadge
            timestamp={data?.fetched_at}
            source={data?.data_source}
            isDelayed
            isCached={Boolean(data?.is_cached)}
          />
          <button onClick={() => loadData(true)} className="btn-secondary text-xs px-3 py-1.5" title="Force refresh from Yahoo Finance">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Benchmark Indices Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {indices.map((idx) => {
          const pos = (idx.pct_change || 0) >= 0;
          return (
            <div key={idx.code} className="card-surface p-4 hover:border-emerald-500/40 transition">
              <div className="flex items-center justify-between gap-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{idx.name}</span>
                <QuoteStatusPill status={idx.quote_status || (idx.available ? (idx.is_cached ? "CACHED" : "DELAYED") : "UNAVAILABLE")} />
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-lg font-bold font-mono">
                  {idx.available ? formatNum(idx.value, 2) : "Unavailable"}
                </span>
                {idx.available && (
                  <span
                    className={`inline-flex items-center text-xs font-semibold ${
                      pos ? "text-emerald-500" : "text-red-500"
                    }`}
                  >
                    {pos ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    {formatPct(idx.pct_change)}
                  </span>
                )}
              </div>
              <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                <div>Open: {formatNum(idx.open)}</div>
                <div>Prev: {formatNum(idx.previous_close)}</div>
                <div>H: {formatNum(idx.high)}</div>
                <div>L: {formatNum(idx.low)}</div>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400 truncate">
                {idx.data_timestamp ? `${idx.exchange} • ${idx.data_timestamp} • ${idx.data_source}` : "Feed unavailable"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Market Breadth & Activity Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Tracked Universe</div>
          <div className="text-xl font-bold mt-1">{overview.tracked_stocks || 0} Stocks</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            NIFTY 50, SENSEX & NSE/BSE ({overview.priced_stocks || 0} priced)
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Advances vs Declines</div>
          <div className="text-xl font-bold mt-1 flex items-center gap-2">
            <span className="text-emerald-500">{overview.advances || 0} ↑</span>
            <span className="text-slate-400">/</span>
            <span className="text-red-500">{overview.declines || 0} ↓</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across priced equities</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Tracked Session Volume</div>
          <div className="text-xl font-bold mt-1 font-mono">{formatVolume(overview.tracked_universe_volume)}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Tracked universe shares traded</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Feed Classification</div>
          <div className="text-xs font-medium text-amber-500 mt-1">{marketStatus.data_feed_type}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {data?.is_cached ? "Served from short-TTL cache" : "Fresh delayed/historical fetch"}
          </div>
        </div>
      </div>

      {/* Movers Table + Sector Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "gainers", label: "Top Gainers", icon: TrendingUp },
                { id: "losers", label: "Top Losers", icon: TrendingDown },
                { id: "active", label: "Most Active", icon: Activity },
                { id: "trending", label: "Trending Movers", icon: Flame },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      activeTab === tab.id
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 dark:bg-navy-850 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <Link to="/explorer" className="text-xs text-emerald-500 hover:underline font-medium">
              Explore all →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 pr-3">Symbol</th>
                  <th className="py-2.5 px-3">Sector</th>
                  <th className="py-2.5 px-3 text-right">Price (₹)</th>
                  <th className="py-2.5 px-3 text-right">Change</th>
                  <th className="py-2.5 px-3 text-right">Volume</th>
                  <th className="py-2.5 pl-3 text-right">Status / Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {tabRows.map((s) => {
                  const pos = (s.pct_change || 0) >= 0;
                  return (
                    <tr key={s.symbol} className="hover:bg-slate-50 dark:hover:bg-navy-850/60 transition">
                      <td className="py-2.5 pr-3">
                        <Link to={`/stocks/${s.symbol}`} className="font-semibold text-slate-900 dark:text-white hover:text-emerald-500">
                          {s.symbol}
                        </Link>
                        <div className="text-[11px] text-slate-500 truncate max-w-[170px]">{s.name}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{s.sector}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium">{formatINR(s.price)}</td>
                      <td className={`py-2.5 px-3 text-right font-mono font-semibold ${pos ? "text-emerald-500" : "text-red-500"}`}>
                        {formatPct(s.pct_change)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-500">{formatVolume(s.volume)}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <QuoteStatusPill status={s.quote_status} />
                          <span className="text-[10px] text-slate-400">{s.data_timestamp || "N/A"}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sector Performance Chart */}
        <div className="card-surface p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Sector Performance (%)</h2>
            <Link to="/sectors" className="text-xs text-emerald-500 hover:underline">
              Details →
            </Link>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectors} layout="vertical" margin={{ left: 10, right: 16 }}>
                <XAxis type="number" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis type="category" dataKey="sector" width={115} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip
                  formatter={(v) => [`${v}%`, "Avg Change"]}
                  contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px", color: "#f8fafc" }}
                />
                <Bar dataKey="avg_pct_change" radius={[0, 4, 4, 0]}>
                  {sectors.map((entry, index) => (
                    <Cell key={index} fill={entry.avg_pct_change >= 0 ? "#10b981" : "#ef4444"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Market News */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold">Recent Indian Market News</h2>
          </div>
          <Link to="/news" className="text-xs text-emerald-500 hover:underline">
            All News →
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {news.map((item, idx) => (
            <a
              key={idx}
              href={item.link}
              target="_blank"
              rel="noreferrer"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 bg-slate-50/50 dark:bg-navy-850/40 transition flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] text-emerald-500 font-medium mb-1">
                  <span>{item.category}</span>
                  <span className="text-slate-400">{item.publisher}</span>
                </div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">{item.title}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{item.summary}</p>
              </div>
              <div className="text-[10px] text-slate-400">{item.published_at}</div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
