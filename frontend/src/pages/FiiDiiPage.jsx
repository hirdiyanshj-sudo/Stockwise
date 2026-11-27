import React, { useEffect, useState } from "react";
import { AlertTriangle, Landmark } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import DataBadge from "../components/DataBadge";
import { formatCrores } from "../utils/formatters";

export default function FiiDiiPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/market/fii-dii").then(setData).catch(() => {});
  }, []);

  const latest = data?.latest || {};
  const history = data?.history || [];
  const isDemo = Boolean(data?.is_demo_data);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-500" />
            FII & DII Cash Market Activity
            {isDemo && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-500 border border-amber-500/40 font-bold">
                DEMO / SAMPLE
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Foreign Institutional Investors (FII/FPI) & Domestic Institutional Investors (DII) net cash flows.
          </p>
        </div>
        <DataBadge timestamp={data?.latest_date} source={data?.data_source} isDemo={isDemo} isDelayed />
      </div>

      {(isDemo || data?.limitation_note) && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <div className="font-bold uppercase tracking-wide">
              {isDemo ? "Sample / Demo Educational Dataset — Not Current Live FII/DII Market Activity" : "Cached / Delayed Exchange Notice"}
            </div>
            <p className="mt-0.5">{data?.limitation_note}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>FII Gross Buy / Sell</span>
            {isDemo && <span className="text-[10px] text-amber-500 font-bold">DEMO</span>}
          </div>
          <div className="text-sm font-mono font-bold mt-1">{formatCrores(latest.fii_buy_cr)} / {formatCrores(latest.fii_sell_cr)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>FII Net Flow</span>
            {isDemo && <span className="text-[10px] text-amber-500 font-bold">DEMO</span>}
          </div>
          <div className={`text-lg font-mono font-bold mt-1 ${(latest.fii_net_cr || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatCrores(latest.fii_net_cr)}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>DII Gross Buy / Sell</span>
            {isDemo && <span className="text-[10px] text-amber-500 font-bold">DEMO</span>}
          </div>
          <div className="text-sm font-mono font-bold mt-1">{formatCrores(latest.dii_buy_cr)} / {formatCrores(latest.dii_sell_cr)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500 flex justify-between">
            <span>DII Net Flow</span>
            {isDemo && <span className="text-[10px] text-amber-500 font-bold">DEMO</span>}
          </div>
          <div className={`text-lg font-mono font-bold mt-1 ${(latest.dii_net_cr || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatCrores(latest.dii_net_cr)}
          </div>
        </div>
      </div>

      <div className="card-surface p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Daily FII vs DII Net Cash Market Flows (₹ Crores)</h2>
          {isDemo && <span className="text-[11px] font-semibold text-amber-500">Sample Demonstration Series</span>}
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar dataKey="fii_net_cr" name="FII Net (₹ Cr)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="dii_net_cr" name="DII Net (₹ Cr)" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
            <tr>
              <th className="py-2.5 px-4 text-left">Date {isDemo ? "(Sample)" : ""}</th>
              <th className="py-2.5 px-3 text-right">FII Buy</th>
              <th className="py-2.5 px-3 text-right">FII Sell</th>
              <th className="py-2.5 px-3 text-right">FII Net</th>
              <th className="py-2.5 px-3 text-right">DII Buy</th>
              <th className="py-2.5 px-3 text-right">DII Sell</th>
              <th className="py-2.5 px-4 text-right">DII Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {[...history].reverse().map((row, idx) => (
              <tr key={idx}>
                <td className="py-2.5 px-4 font-sans font-medium">{row.date}</td>
                <td className="py-2.5 px-3 text-right">{row.fii_buy_cr?.toLocaleString("en-IN")}</td>
                <td className="py-2.5 px-3 text-right">{row.fii_sell_cr?.toLocaleString("en-IN")}</td>
                <td className={`py-2.5 px-3 text-right font-semibold ${row.fii_net_cr >= 0 ? "text-emerald-500" : "text-red-500"}`}>{row.fii_net_cr?.toLocaleString("en-IN")}</td>
                <td className="py-2.5 px-3 text-right">{row.dii_buy_cr?.toLocaleString("en-IN")}</td>
                <td className="py-2.5 px-3 text-right">{row.dii_sell_cr?.toLocaleString("en-IN")}</td>
                <td className={`py-2.5 px-4 text-right font-semibold ${row.dii_net_cr >= 0 ? "text-emerald-500" : "text-red-500"}`}>{row.dii_net_cr?.toLocaleString("en-IN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
