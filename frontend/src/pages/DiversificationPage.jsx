import React, { useEffect, useState } from "react";
import { PieChart as PieIcon, Plus, Trash2 } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { formatINR } from "../utils/formatters";

const COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

export default function DiversificationPage() {
  const [data, setData] = useState(null);
  const [stocks, setStocks] = useState([]);
  const [customRows, setCustomRows] = useState([
    { symbol: "RELIANCE", amount: "40000" },
    { symbol: "TCS", amount: "30000" },
    { symbol: "HDFCBANK", amount: "30000" },
  ]);

  useEffect(() => {
    api.get("/diversification").then(setData).catch(() => {});
    api.get("/market/stocks").then((r) => setStocks(r.stocks || [])).catch(() => {});
  }, []);

  const runCustom = async () => {
    const res = await api.post("/diversification", { holdings: customRows });
    setData(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <PieIcon className="h-5 w-5 text-emerald-500" />
          Portfolio Diversification Analyser
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Inspect sector weights, individual stock concentration, and Large/Mid/Small-cap exposure.
        </p>
      </div>

      {/* What-If Custom Allocation Builder */}
      <div className="card-surface p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Test Custom Portfolio Allocation (What-If Simulator)</h2>
          <button onClick={() => setCustomRows([...customRows, { symbol: "INFY", amount: "20000" }])} className="btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Row
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {customRows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <select
                value={row.symbol}
                onChange={(e) => {
                  const next = [...customRows];
                  next[idx].symbol = e.target.value;
                  setCustomRows(next);
                }}
                className="input-field py-1.5 text-xs"
              >
                {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
              </select>
              <input
                type="number"
                value={row.amount}
                onChange={(e) => {
                  const next = [...customRows];
                  next[idx].amount = e.target.value;
                  setCustomRows(next);
                }}
                className="input-field py-1.5 text-xs w-28"
                placeholder="₹ Amount"
              />
              {customRows.length > 1 && (
                <button onClick={() => setCustomRows(customRows.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={runCustom} className="btn-primary text-xs">Analyse Custom Allocation</button>
          <button onClick={() => api.get("/diversification").then(setData)} className="btn-secondary text-xs">Load My Portfolio</button>
        </div>
      </div>

      {data?.has_holdings ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="card-surface p-4">
              <div className="text-xs text-slate-500">Source</div>
              <div className="text-sm font-bold mt-1">{data.source_label}</div>
            </div>
            <div className="card-surface p-4">
              <div className="text-xs text-slate-500">Analysed Capital</div>
              <div className="text-lg font-bold font-mono mt-1">{formatINR(data.total_value)}</div>
            </div>
            <div className="card-surface p-4">
              <div className="text-xs text-slate-500">Concentration Diagnostic</div>
              <div className="text-sm font-bold text-amber-500 mt-1">{data.concentration_level} (HHI: {data.hhi_score})</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5 space-y-3">
              <h2 className="text-sm font-bold">Sector Allocation (%)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.sector_allocation} dataKey="value" nameKey="name" outerRadius={85} label={({ name, pct }) => `${name} ${pct}%`}>
                      {data.sector_allocation.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => formatINR(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-5 space-y-3">
              <h2 className="text-sm font-bold">Market Cap & Stock Allocation (%)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.cap_allocation}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <Tooltip formatter={(v) => `${v}%`} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                    <Bar dataKey="pct" name="Exposure %" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card-surface p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold">Portfolio Risk Observations & Educational Suggestions</h2>
            <ul className="list-disc pl-5 space-y-1 text-amber-500">
              {data.observations.map((o, i) => <li key={i}>{o}</li>)}
            </ul>
            <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
              {data.suggestions.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
            <p className="text-[11px] text-slate-400 pt-1">{data.disclaimer}</p>
          </div>
        </>
      ) : (
        <div className="card-surface p-6 text-xs text-slate-500">{data?.message || "No portfolio data loaded yet."}</div>
      )}
    </div>
  );
}
