import React, { useEffect, useState } from "react";
import { Bell, CheckCircle2, RefreshCw, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { formatINR } from "../utils/formatters";

export default function PriceAlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [note, setNote] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [form, setForm] = useState({ symbol: "RELIANCE", condition_type: "ABOVE", target_value: "", note: "" });

  const load = async () => {
    const [a, s] = await Promise.all([api.get("/alerts"), api.get("/market/stocks")]);
    setAlerts(a.alerts || []);
    setNote(a.monitoring_note || "");
    setStocks(s.stocks || []);
  };

  useEffect(() => {
    load();
  }, []);

  const createAlert = async (e) => {
    e.preventDefault();
    setStatusMsg("");
    try {
      const res = await api.post("/alerts", form);
      setStatusMsg(res.message);
      setForm({ ...form, target_value: "", note: "" });
      load();
    } catch (err) {
      setStatusMsg(err.message);
    }
  };

  const checkNow = async () => {
    const res = await api.post("/alerts/check-now", {});
    setStatusMsg(res.message);
    load();
  };

  const removeAlert = async (id) => {
    await api.del(`/alerts/${id}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Bell className="h-5 w-5 text-emerald-500" />
            Price Alerts
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{note}</p>
        </div>
        <button onClick={checkNow} className="btn-secondary text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Check Conditions Now
        </button>
      </div>

      {statusMsg && <div className="p-3 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-medium">{statusMsg}</div>}

      <form onSubmit={createAlert} className="card-surface p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Stock</label>
          <select value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })} className="input-field py-1.5 text-xs">
            {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Condition</label>
          <select value={form.condition_type} onChange={(e) => setForm({ ...form, condition_type: e.target.value })} className="input-field py-1.5 text-xs">
            <option value="ABOVE">Target Price &gt;= (₹)</option>
            <option value="BELOW">Lower Price &lt;= (₹)</option>
            <option value="PCT_CHANGE_UP">Daily Gain &gt;= (%)</option>
            <option value="PCT_CHANGE_DOWN">Daily Drop &gt;= (%)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Target Value</label>
          <input type="number" step="any" required value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} placeholder="e.g. 1500 or 3" className="input-field py-1.5 text-xs" />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Note</label>
          <input type="text" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Breakout watch" className="input-field py-1.5 text-xs" />
        </div>
        <button type="submit" className="btn-primary text-xs py-2">Create Alert</button>
      </form>

      <div className="card-surface overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
            <tr>
              <th className="py-3 px-4 text-left">Stock</th>
              <th className="py-3 px-3 text-left">Condition</th>
              <th className="py-3 px-3 text-right">Target</th>
              <th className="py-3 px-3 text-right">Latest Price</th>
              <th className="py-3 px-3 text-left">Status</th>
              <th className="py-3 px-4 text-right">Delete</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {alerts.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">No price alerts configured yet.</td></tr>
            ) : (
              alerts.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-4 font-semibold">{a.symbol}</td>
                  <td className="py-2.5 px-3">{a.condition_type}</td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {a.condition_type.includes("PCT") ? `${a.target_value}%` : formatINR(a.target_value)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatINR(a.current_price)}</td>
                  <td className="py-2.5 px-3">
                    {a.is_triggered ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Triggered @ {formatINR(a.triggered_price)}
                      </span>
                    ) : (
                      <span className="text-amber-500 font-medium">Active (Polling)</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button onClick={() => removeAlert(a.id)} className="text-slate-400 hover:text-red-500">
                      <Trash2 className="h-4 w-4 inline" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
