import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { formatINR, formatPct } from "../utils/formatters";

const PIE_COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316"];

export default function PortfolioPage() {
  const [data, setData] = useState(null);
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    symbol: "RELIANCE",
    tx_type: "BUY",
    exchange: "NSE",
    quantity: "",
    price: "",
    brokerage: "20",
    taxes_charges: "0",
    tx_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadPortfolio = async () => {
    setLoading(true);
    try {
      const [p, s] = await Promise.all([api.get("/portfolio"), api.get("/market/stocks")]);
      setData(p);
      setStocks(s.stocks || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPortfolio();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      if (editingId) {
        await api.put(`/portfolio/transactions/${editingId}`, form);
        setEditingId(null);
      } else {
        await api.post("/portfolio/transactions", form);
      }
      setForm({ ...form, quantity: "", price: "", notes: "" });
      loadPortfolio();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const startEdit = (t) => {
    setEditingId(t.id);
    setForm({
      symbol: t.symbol,
      tx_type: t.tx_type,
      exchange: t.exchange,
      quantity: String(t.quantity),
      price: String(t.price),
      brokerage: String(t.brokerage || 0),
      taxes_charges: String(t.taxes_charges || 0),
      tx_date: t.tx_date,
      notes: t.notes || "",
    });
  };

  const deleteTx = async (id) => {
    try {
      await api.del(`/portfolio/transactions/${id}`);
      loadPortfolio();
    } catch (e) {
      setErr(e.message);
    }
  };

  const summary = data?.summary || {};
  const holdings = data?.holdings || [];
  const sectors = data?.sector_allocation || [];
  const txs = data?.transactions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">My Personal Portfolio</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track transactions, brokerage costs, realised/unrealised P&L, and sector allocation using latest available prices.
          </p>
        </div>
        <Link to="/diversification" className="btn-secondary text-xs">Analyse Diversification →</Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Total Invested</div>
          <div className="text-lg font-bold font-mono mt-1">{formatINR(summary.total_invested)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Current Value</div>
          <div className="text-lg font-bold font-mono mt-1">{formatINR(summary.current_value)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Unrealised P&L</div>
          <div className={`text-lg font-bold font-mono mt-1 ${(summary.unrealised_pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatINR(summary.unrealised_pnl)}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Overall Return</div>
          <div className={`text-lg font-bold font-mono mt-1 ${(summary.overall_return_pct || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatPct(summary.overall_return_pct)}
          </div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Realised P&L</div>
          <div className={`text-lg font-bold font-mono mt-1 ${(summary.realised_pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatINR(summary.realised_pnl)}
          </div>
        </div>
      </div>

      {/* Add/Edit Transaction Form */}
      <form onSubmit={handleSubmit} className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">{editingId ? "Edit Transaction" : "Record Buy / Sell Transaction"}</h2>
          {editingId && (
            <button type="button" onClick={() => setEditingId(null)} className="text-xs text-slate-400 hover:underline">
              Cancel Edit
            </button>
          )}
        </div>
        {err && <div className="text-xs text-red-500 bg-red-500/10 p-2.5 rounded-lg">{err}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Stock</label>
            <select
              value={form.symbol}
              disabled={Boolean(editingId)}
              onChange={(e) => setForm({ ...form, symbol: e.target.value })}
              className="input-field py-1.5 text-xs"
            >
              {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Type</label>
            <select value={form.tx_type} onChange={(e) => setForm({ ...form, tx_type: e.target.value })} className="input-field py-1.5 text-xs">
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Qty</label>
            <input type="number" step="any" required className="input-field py-1.5 text-xs" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="10" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Price (₹)</label>
            <input type="number" step="any" required className="input-field py-1.5 text-xs" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="1400" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Brokerage (₹)</label>
            <input type="number" step="any" className="input-field py-1.5 text-xs" value={form.brokerage} onChange={(e) => setForm({ ...form, brokerage: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Taxes/STT (₹)</label>
            <input type="number" step="any" className="input-field py-1.5 text-xs" value={form.taxes_charges} onChange={(e) => setForm({ ...form, taxes_charges: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Date</label>
            <input type="date" required className="input-field py-1.5 text-xs" value={form.tx_date} onChange={(e) => setForm({ ...form, tx_date: e.target.value })} />
          </div>
          <div className="flex items-end">
            <button type="submit" className="btn-primary w-full text-xs py-2">
              <Plus className="h-3.5 w-3.5" />
              {editingId ? "Update" : "Add"}
            </button>
          </div>
        </div>
      </form>

      {/* Holdings & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">Active Holdings</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 text-left">Stock</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Avg Buy</th>
                  <th className="py-2.5 px-3 text-right">Latest Price</th>
                  <th className="py-2.5 px-3 text-right">Value</th>
                  <th className="py-2.5 px-3 text-right">P&L</th>
                  <th className="py-2.5 px-4 text-right">Wt %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={7} className="py-8 text-center text-slate-500">Loading holdings...</td></tr>
                ) : holdings.length === 0 ? (
                  <tr><td colSpan={7} className="py-8 text-center text-slate-500">No active holdings yet. Record a BUY transaction above.</td></tr>
                ) : (
                  holdings.map((h) => (
                    <tr key={h.symbol}>
                      <td className="py-2.5 px-4">
                        <Link to={`/stocks/${h.symbol}`} className="font-semibold hover:text-emerald-500">{h.symbol}</Link>
                        <div className="text-[10px] text-slate-400">{h.sector}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{h.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatINR(h.avg_buy_price)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatINR(h.current_price)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatINR(h.current_value)}</td>
                      <td className={`py-2.5 px-3 text-right font-mono font-semibold ${h.unrealised_pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {formatINR(h.unrealised_pnl)} ({formatPct(h.return_pct)})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{h.weight_pct}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-bold">Sector Allocation</h2>
          {sectors.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sectors} dataKey="value" nameKey="sector" outerRadius={80} label={({ sector, pct }) => `${sector} ${pct}%`}>
                    {sectors.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatINR(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Add holdings to visualize sector allocation.</p>
          )}
        </div>
      </div>

      {/* Capital Timeline */}
      {(data?.performance_timeline?.length || 0) > 0 && (
        <div className="card-surface p-5 space-y-3">
          <h2 className="text-sm font-bold">Invested Capital Timeline</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.performance_timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                <Area type="monotone" dataKey="invested_capital" name="Invested Capital" stroke="#10b981" fill="rgba(16,185,129,0.2)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Transaction History */}
      <div className="card-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">Transaction Ledger</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 text-left">Date</th>
                <th className="py-2.5 px-3 text-left">Stock</th>
                <th className="py-2.5 px-3 text-left">Type</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Price</th>
                <th className="py-2.5 px-3 text-right">Charges</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {txs.length === 0 ? (
                <tr><td colSpan={7} className="py-6 text-center text-slate-500">No transactions recorded yet.</td></tr>
              ) : (
                txs.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 font-mono">{t.tx_date}</td>
                    <td className="py-2.5 px-3 font-semibold">{t.symbol}</td>
                    <td className={`py-2.5 px-3 font-semibold ${t.tx_type === "BUY" ? "text-emerald-500" : "text-red-500"}`}>{t.tx_type}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{t.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatINR(t.price)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatINR((t.brokerage || 0) + (t.taxes_charges || 0))}</td>
                    <td className="py-2.5 px-4 text-right space-x-2">
                      <button onClick={() => startEdit(t)} className="text-slate-400 hover:text-emerald-500"><Edit2 className="h-3.5 w-3.5 inline" /></button>
                      <button onClick={() => deleteTx(t.id)} className="text-slate-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5 inline" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
