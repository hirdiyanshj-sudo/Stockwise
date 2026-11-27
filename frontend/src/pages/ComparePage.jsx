import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GitCompare, Search } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCrores, formatINR, formatNum } from "../utils/formatters";

const COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#a855f7"];

export default function ComparePage() {
  const { exchange } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSyms = (searchParams.get("symbols") || "TCS,INFY").split(",").filter(Boolean).slice(0, 4);

  const [universe, setUniverse] = useState([]);
  const [filterText, setFilterText] = useState("");
  const [selected, setSelected] = useState(initialSyms.length >= 2 ? initialSyms : ["TCS", "INFY"]);
  const [range, setRange] = useState("1Y");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/market/stocks?exchange=${exchange}`).then((res) => setUniverse(res.stocks || [])).catch(() => {});
  }, [exchange]);

  const loadComparison = async (syms = selected, rng = range) => {
    if (syms.length < 2) return;
    setLoading(true);
    try {
      const res = await api.get(`/market/compare?symbols=${syms.join(",")}&range=${rng}&exchange=${exchange}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComparison(selected, range);
  }, [exchange]);

  const toggleSymbol = (sym) => {
    if (selected.includes(sym)) {
      if (selected.length <= 2) return;
      setSelected(selected.filter((s) => s !== sym));
    } else if (selected.length < 4) {
      setSelected([...selected, sym]);
    }
  };

  const filteredUniverse = universe.filter((u) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return u.symbol.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
  });

  const companies = data?.companies || [];
  const rows = [
    ["Stock Price", (c) => formatINR(c.price)],
    ["Market Cap", (c) => formatCrores(c.market_cap_cr)],
    ["P/E Ratio", (c) => formatNum(c.pe_ratio, 2, "x")],
    ["EPS", (c) => formatINR(c.eps)],
    ["ROE (%)", (c) => formatNum(c.roe, 2, "%")],
    ["ROCE (%)", (c) => formatNum(c.roce, 2, "%")],
    ["Debt-to-Equity", (c) => formatNum(c.debt_to_equity, 2)],
    ["Revenue (₹ Cr)", (c) => formatCrores(c.revenue_cr)],
    ["Revenue Growth (%)", (c) => formatNum(c.revenue_growth, 2, "%")],
    ["Net Profit (₹ Cr)", (c) => formatCrores(c.net_profit_cr)],
    ["Profit Growth (%)", (c) => formatNum(c.profit_growth, 2, "%")],
    ["Dividend Yield (%)", (c) => formatNum(c.dividend_yield, 2, "%")],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Compare Indian Companies (2–4 Stocks)</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Side-by-side fundamental comparison and indexed price performance (% return from period start).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={range} onChange={(e) => { setRange(e.target.value); loadComparison(selected, e.target.value); }} className="input-field w-28 text-xs">
            {["1M", "6M", "1Y", "5Y"].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button onClick={() => loadComparison(selected, range)} className="btn-primary text-xs">
            <GitCompare className="h-4 w-4" />
            Compare ({selected.length})
          </button>
        </div>
      </div>

      {/* Selector Chips with search */}
      <div className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold">
            Selected ({selected.length}/4): <span className="text-emerald-500 font-mono">{selected.join(", ")}</span>
          </div>
          <div className="relative w-60">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter symbols..."
              className="input-field pl-8 py-1 text-xs"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
          {filteredUniverse.map((u) => {
            const active = selected.includes(u.symbol);
            return (
              <button
                key={u.symbol}
                onClick={() => toggleSymbol(u.symbol)}
                title={u.name}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-slate-50 dark:bg-navy-850 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {u.symbol}
              </button>
            );
          })}
        </div>
      </div>

      {/* Historical Indexed Performance Chart */}
      <div className="card-surface p-5 space-y-3">
        <h2 className="text-sm font-bold">Indexed Historical Return Comparison ({range})</h2>
        {loading ? (
          <div className="h-72 flex items-center justify-center text-xs text-slate-500">Loading comparison chart...</div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.performance_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#94a3b8" }} minTickGap={30} />
                <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip formatter={(v) => `${v}%`} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {selected.map((sym, i) => (
                  <Line key={sym} type="monotone" dataKey={sym} stroke={COLORS[i % COLORS.length]} dot={false} strokeWidth={2} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Comparison Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
              <tr>
                <th className="py-3 px-4 text-left">Metric</th>
                {companies.map((c, idx) => (
                  <th key={c.symbol} className="py-3 px-4 text-right">
                    <span style={{ color: COLORS[idx % COLORS.length] }} className="font-bold">{c.symbol}</span>
                    <div className="text-[10px] font-normal text-slate-400">{c.sector}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(([label, getter]) => (
                <tr key={label}>
                  <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-slate-300">{label}</td>
                  {companies.map((c) => (
                    <td key={c.symbol} className="py-2.5 px-4 text-right font-mono">{getter(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
