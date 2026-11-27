import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import DataBadge from "../components/DataBadge";
import { formatINR, formatPct } from "../utils/formatters";

export default function SectorAnalysisPage() {
  const { exchange } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get(`/market/sectors?exchange=${exchange}`).then(setData).catch(() => {});
  }, [exchange]);

  const sectors = data?.sectors || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Layers className="h-5 w-5 text-emerald-500" />
            Sector-Wise Market Performance
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Average daily performance, top gainers, and laggards across 10 core Indian market sectors.
          </p>
        </div>
        <DataBadge timestamp={data?.fetched_at} source={data?.data_source} isDelayed />
      </div>

      <div className="card-surface p-5">
        <h2 className="text-sm font-bold mb-3">Sector Average Daily Return (%)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sectors}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="sector" tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <Tooltip formatter={(v) => `${v}%`} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
              <Bar dataKey="avg_pct_change" name="Avg Change %" radius={[4, 4, 0, 0]}>
                {sectors.map((s, i) => <Cell key={i} fill={s.avg_pct_change >= 0 ? "#10b981" : "#ef4444"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sectors.map((sec) => (
          <div key={sec.sector} className="card-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">{sec.sector}</h3>
                <div className="text-[11px] text-slate-400">{sec.stock_count} tracked stocks</div>
              </div>
              <span className={`text-base font-bold font-mono ${sec.avg_pct_change >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                {formatPct(sec.avg_pct_change)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {sec.top_performer && (
                <Link to={`/stocks/${sec.top_performer.symbol}`} className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <div className="text-[10px] text-emerald-500 font-semibold">Top Performer</div>
                  <div className="font-bold">{sec.top_performer.symbol}</div>
                  <div className="font-mono text-emerald-500">{formatINR(sec.top_performer.price)} ({formatPct(sec.top_performer.pct_change)})</div>
                </Link>
              )}
              {sec.worst_performer && (
                <Link to={`/stocks/${sec.worst_performer.symbol}`} className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20">
                  <div className="text-[10px] text-red-500 font-semibold">Weakest Performer</div>
                  <div className="font-bold">{sec.worst_performer.symbol}</div>
                  <div className="font-mono text-red-500">{formatINR(sec.worst_performer.price)} ({formatPct(sec.worst_performer.pct_change)})</div>
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
