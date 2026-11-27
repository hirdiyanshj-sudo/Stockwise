import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Star, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { formatINR, formatPct } from "../utils/formatters";

export default function WatchlistPage() {
  const [watchlists, setWatchlists] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [newWlName, setNewWlName] = useState("");
  const [selectedWlId, setSelectedWlId] = useState(null);
  const [addSym, setAddSym] = useState("RELIANCE");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [w, s] = await Promise.all([api.get("/watchlists"), api.get("/market/stocks")]);
      const lists = w.watchlists || [];
      setWatchlists(lists);
      setStocks(s.stocks || []);
      if (lists.length && (!selectedWlId || !lists.some((x) => x.id === selectedWlId))) {
        setSelectedWlId(lists[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createWatchlist = async (e) => {
    e.preventDefault();
    if (!newWlName.trim()) return;
    const res = await api.post("/watchlists", { name: newWlName });
    setNewWlName("");
    await load();
    if (res.watchlist?.id) setSelectedWlId(res.watchlist.id);
  };

  const addStock = async () => {
    if (!selectedWlId) return;
    await api.post(`/watchlists/${selectedWlId}/stocks`, { symbol: addSym });
    load();
  };

  const removeStock = async (wlId, symbol) => {
    await api.del(`/watchlists/${wlId}/stocks/${symbol}`);
    load();
  };

  const deleteWl = async (wlId) => {
    await api.del(`/watchlists/${wlId}`);
    load();
  };

  const active = watchlists.find((w) => w.id === selectedWlId) || watchlists[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-400" />
          Watchlists
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Organize and monitor multiple custom lists of NSE/BSE stocks.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {watchlists.map((wl) => (
            <div key={wl.id} className="inline-flex items-center">
              <button
                onClick={() => setSelectedWlId(wl.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  active?.id === wl.id
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"
                }`}
              >
                {wl.name} ({wl.stocks.length})
              </button>
              {watchlists.length > 1 && (
                <button onClick={() => deleteWl(wl.id)} className="ml-1 text-slate-400 hover:text-red-500 p-1" title="Delete Watchlist">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={createWatchlist} className="flex gap-2">
          <input
            type="text"
            value={newWlName}
            onChange={(e) => setNewWlName(e.target.value)}
            placeholder="New watchlist name..."
            className="input-field w-44 text-xs py-1.5"
          />
          <button type="submit" className="btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" />
            Create List
          </button>
        </form>
      </div>

      {active && (
        <div className="card-surface p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium">Add stock to <strong>{active.name}</strong>:</span>
          <select value={addSym} onChange={(e) => setAddSym(e.target.value)} className="input-field w-48 text-xs py-1.5">
            {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} — {s.name.slice(0, 20)}</option>)}
          </select>
          <button onClick={addStock} className="btn-primary text-xs py-1.5">Add Stock</button>
        </div>
      )}

      <div className="card-surface overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
            <tr>
              <th className="py-3 px-4 text-left">Symbol</th>
              <th className="py-3 px-3 text-left">Sector</th>
              <th className="py-3 px-3 text-right">Latest Price</th>
              <th className="py-3 px-3 text-right">Change %</th>
              <th className="py-3 px-3 text-right">Timestamp</th>
              <th className="py-3 px-4 text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">Loading watchlists...</td></tr>
            ) : !active?.stocks?.length ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">This watchlist is empty. Add stocks above or from Stock Explorer.</td></tr>
            ) : (
              active.stocks.map((s) => (
                <tr key={s.symbol} className="hover:bg-slate-50 dark:hover:bg-navy-850/60">
                  <td className="py-2.5 px-4">
                    <Link to={`/stocks/${s.symbol}`} className="font-semibold hover:text-emerald-500">{s.symbol}</Link>
                    <div className="text-[11px] text-slate-500">{s.name}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">{s.sector}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatINR(s.price)}</td>
                  <td className={`py-2.5 px-3 text-right font-mono font-semibold ${(s.pct_change || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                    {formatPct(s.pct_change)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-400">{s.data_timestamp || "N/A"}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button onClick={() => removeStock(active.id, s.symbol)} className="text-slate-400 hover:text-red-500">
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
