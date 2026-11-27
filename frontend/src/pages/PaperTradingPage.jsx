import React, { useEffect, useState } from "react";
import { AlertTriangle, RotateCcw, Wallet } from "lucide-react";
import { api } from "../api/client";
import { formatINR, formatPct } from "../utils/formatters";

export default function PaperTradingPage() {
  const [data, setData] = useState(null);
  const [stocks, setStocks] = useState([]);
  const [symbol, setSymbol] = useState("RELIANCE");
  const [txType, setTxType] = useState("BUY");
  const [quantity, setQuantity] = useState("5");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [p, s] = await Promise.all([api.get("/paper-trading"), api.get("/market/stocks")]);
    setData(p);
    setStocks(s.stocks || []);
  };

  useEffect(() => {
    load();
  }, []);

  const placeOrder = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await api.post("/paper-trading/order", { symbol, tx_type: txType, quantity: Number(quantity) });
      setMsg(res.message);
      load();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const resetAccount = async () => {
    await api.post("/paper-trading/reset", {});
    setMsg("Virtual paper trading account reset to ₹1,00,000.");
    load();
  };

  const acct = data?.account || {};
  const selectedStock = stocks.find((s) => s.symbol === symbol);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-500" />
            Paper Trading Simulator (Virtual ₹1,00,000)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Practice buying and selling Indian equities using latest available market prices.</p>
        </div>
        <button onClick={resetAccount} className="btn-secondary text-xs">
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to ₹1,00,000
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-300 flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {data?.simulation_notice || "SIMULATED PAPER TRADING ONLY — No real stock orders are ever executed."}
      </div>

      {/* Account Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Virtual Cash Balance</div>
          <div className="text-lg font-bold font-mono mt-1">{formatINR(acct.cash_balance)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Virtual Holdings Value</div>
          <div className="text-lg font-bold font-mono mt-1">{formatINR(acct.holdings_value)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Total Simulated Equity</div>
          <div className="text-lg font-bold font-mono mt-1">{formatINR(acct.total_equity)}</div>
        </div>
        <div className="card-surface p-4">
          <div className="text-xs text-slate-500">Simulated P&L</div>
          <div className={`text-lg font-bold font-mono mt-1 ${(acct.overall_pnl || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatINR(acct.overall_pnl)} ({formatPct(acct.overall_pnl_pct)})
          </div>
        </div>
      </div>

      {/* Simulated Order Ticket */}
      <form onSubmit={placeOrder} className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Place Simulated Order</h2>
          <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">SIMULATED EXECUTION</span>
        </div>
        {msg && <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs">{msg}</div>}
        {err && <div className="p-2.5 rounded-lg bg-red-500/15 text-red-500 text-xs">{err}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Stock</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="input-field py-1.5 text-xs">
              {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} ({formatINR(s.price)})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Side</label>
            <select value={txType} onChange={(e) => setTxType(e.target.value)} className="input-field py-1.5 text-xs">
              <option value="BUY">SIMULATED BUY</option>
              <option value="SELL">SIMULATED SELL</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Quantity</label>
            <input type="number" min="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input-field py-1.5 text-xs" />
          </div>
          <button type="submit" disabled={busy} className="btn-primary text-xs py-2">
            {busy ? "Executing..." : `Execute Simulated ${txType} (${selectedStock?.price ? formatINR(selectedStock.price * Number(quantity || 0)) : ""})`}
          </button>
        </div>
      </form>

      {/* Holdings & History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">Virtual Holdings</div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 text-left">Symbol</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Avg Price</th>
                <th className="py-2.5 px-3 text-right">LTP</th>
                <th className="py-2.5 px-4 text-right">P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {!data?.holdings?.length ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">No virtual holdings yet.</td></tr>
              ) : (
                data.holdings.map((h) => (
                  <tr key={h.symbol}>
                    <td className="py-2.5 px-4 font-semibold">{h.symbol}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{h.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatINR(h.avg_price)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatINR(h.current_price)}</td>
                    <td className={`py-2.5 px-4 text-right font-mono font-semibold ${h.pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {formatINR(h.pnl)} ({formatPct(h.pnl_pct)})
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="card-surface overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-bold">Simulated Order History</div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 text-left">Stock</th>
                <th className="py-2.5 px-3 text-left">Type</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Price</th>
                <th className="py-2.5 px-4 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {!data?.transactions?.length ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-500">No simulated orders executed yet.</td></tr>
              ) : (
                data.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 font-semibold">{t.symbol} <span className="text-[10px] text-amber-500">[SIM]</span></td>
                    <td className={`py-2.5 px-3 font-semibold ${t.tx_type === "BUY" ? "text-emerald-500" : "text-red-500"}`}>{t.tx_type}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{t.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatINR(t.price)}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatINR(t.total_amount)}</td>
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
