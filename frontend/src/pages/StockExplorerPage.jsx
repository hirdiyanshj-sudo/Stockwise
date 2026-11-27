import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search, Star } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import DataBadge, { QuoteStatusPill } from "../components/DataBadge";
import { formatCrores, formatINR, formatPct } from "../utils/formatters";

const SECTORS = [
  "ALL",
  "Banking",
  "IT",
  "Automobile",
  "Pharmaceuticals",
  "FMCG",
  "Energy",
  "Metals",
  "Infrastructure",
  "Real Estate",
  "Financial Services",
  "Consumer & Retail",
  "Materials & Cement",
  "Healthcare",
];

export default function StockExplorerPage() {
  const { user, exchange, setExchange } = useAuth();
  const navigate = useNavigate();
  const [stocks, setStocks] = useState([]);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("ALL");
  const [cap, setCap] = useState("ALL");
  const [indexFilter, setIndexFilter] = useState("ALL");
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [newSymbol, setNewSymbol] = useState("");
  const [addMsg, setAddMsg] = useState("");
  const [addErr, setAddErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [watchlistId, setWatchlistId] = useState(null);
  const [toast, setToast] = useState("");

  const loadStocks = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ exchange });
      if (q) params.set("q", q);
      if (sector !== "ALL") params.set("sector", sector);
      if (cap !== "ALL") params.set("cap", cap);
      if (indexFilter !== "ALL") params.set("index", indexFilter);
      const res = await api.get(`/market/stocks?${params.toString()}`);
      setStocks(res.stocks || []);
      setMeta({ fetched_at: res.fetched_at, data_source: res.data_source, is_cached: res.is_cached });
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStocks();
  }, [exchange, sector, cap, indexFilter]);

  useEffect(() => {
    if (user) {
      api.get("/watchlists").then((res) => {
        if (res.watchlists?.length) setWatchlistId(res.watchlists[0].id);
      }).catch(() => {});
    }
  }, [user]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadStocks();
  };

  const handleAddSymbol = async (e) => {
    e.preventDefault();
    setAddMsg("");
    setAddErr("");
    setAdding(true);
    try {
      const res = await api.post("/market/stocks", { symbol: newSymbol, exchange });
      setAddMsg(res.message);
      setNewSymbol("");
      loadStocks();
    } catch (err) {
      setAddErr(err.message || "Could not add stock symbol.");
    } finally {
      setAdding(false);
    }
  };

  const handleWatchlist = async (symbol) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      const res = await api.post(`/watchlists/${watchlistId}/stocks`, { symbol });
      setToast(res.message);
      setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setToast(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">NSE & BSE Stock Explorer ({stocks.length})</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Includes NIFTY 50, SENSEX 30 & popular NSE/BSE companies. Search, filter, or add new symbols.
          </p>
        </div>
        <DataBadge timestamp={meta.fetched_at} source={meta.data_source} isDelayed isCached={Boolean(meta.is_cached)} />
      </div>

      {toast && (
        <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-500 font-medium">
          {toast}
        </div>
      )}

      {/* Filters & Add Symbol */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleSearchSubmit} className="lg:col-span-2 card-surface p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Company name, symbol (TCS), or BSE code (532540)..."
              className="input-field pl-9"
            />
          </div>
          <select value={indexFilter} onChange={(e) => setIndexFilter(e.target.value)} className="input-field w-auto">
            <option value="ALL">All Indices</option>
            <option value="NIFTY 50">NIFTY 50</option>
            <option value="SENSEX">SENSEX</option>
            <option value="NIFTY Next 50">NIFTY Next 50</option>
          </select>
          <select value={sector} onChange={(e) => setSector(e.target.value)} className="input-field w-auto">
            {SECTORS.map((s) => (
              <option key={s} value={s}>{s === "ALL" ? "All Sectors" : s}</option>
            ))}
          </select>
          <select value={cap} onChange={(e) => setCap(e.target.value)} className="input-field w-auto">
            <option value="ALL">All Caps</option>
            <option value="Large Cap">Large Cap</option>
            <option value="Mid Cap">Mid Cap</option>
            <option value="Small Cap">Small Cap</option>
          </select>
          <select value={exchange} onChange={(e) => setExchange(e.target.value)} className="input-field w-auto">
            <option value="NSE">NSE (.NS)</option>
            <option value="BSE">BSE (.BO)</option>
          </select>
          <button type="submit" className="btn-primary">Search</button>
        </form>

        <form onSubmit={handleAddSymbol} className="card-surface p-4 space-y-2">
          <div className="text-xs font-semibold">Add Custom NSE/BSE Symbol</div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
              placeholder="e.g. DIXON, POLYCAB, NYKAA"
              className="input-field"
            />
            <button type="submit" disabled={adding} className="btn-secondary shrink-0">
              <Plus className="h-4 w-4" />
              {adding ? "Checking..." : "Add"}
            </button>
          </div>
          {addMsg && <p className="text-[11px] text-emerald-500">{addMsg}</p>}
          {addErr && <p className="text-[11px] text-red-500">{addErr}</p>}
        </form>
      </div>

      {/* Stock Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 text-left">Company</th>
                <th className="py-3 px-3 text-left">NSE / BSE</th>
                <th className="py-3 px-3 text-left">Sector & Index</th>
                <th className="py-3 px-3 text-right">Latest Price</th>
                <th className="py-3 px-3 text-right">Change %</th>
                <th className="py-3 px-3 text-right">Market Cap</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">Loading NSE/BSE equities...</td>
                </tr>
              ) : stocks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">No matching stocks found.</td>
                </tr>
              ) : (
                stocks.map((s) => {
                  const pos = (s.pct_change || 0) >= 0;
                  return (
                    <tr key={s.symbol} className="hover:bg-slate-50 dark:hover:bg-navy-850/60 transition">
                      <td className="py-3 px-4">
                        <Link to={`/stocks/${s.symbol}`} className="font-semibold text-sm text-slate-900 dark:text-white hover:text-emerald-500">
                          {s.symbol}
                        </Link>
                        <div className="text-[11px] text-slate-500">{s.name}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        <div>{s.nse_symbol}</div>
                        <div>{s.bse_code ? `BSE: ${s.bse_code}` : s.bse_symbol}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300 mr-1">
                          {s.sector}
                        </span>
                        <span className="text-[11px] text-slate-400">{s.cap_category}</span>
                        {s.index_memberships && (
                          <div className="text-[10px] text-emerald-500 mt-0.5">{s.index_memberships}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold">
                        <div>{formatINR(s.price)}</div>
                        <div className="mt-0.5"><QuoteStatusPill status={s.quote_status} /></div>
                      </td>
                      <td className={`py-3 px-3 text-right font-mono font-semibold ${pos ? "text-emerald-500" : "text-red-500"}`}>
                        {formatPct(s.pct_change)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{formatCrores(s.market_cap_cr)}</td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => handleWatchlist(s.symbol)}
                          className="btn-secondary px-2.5 py-1 text-[11px]"
                          title="Add to Watchlist"
                        >
                          <Star className="h-3.5 w-3.5 text-amber-400" />
                          Watch
                        </button>
                        <Link to={`/stocks/${s.symbol}`} className="btn-primary px-2.5 py-1 text-[11px]">
                          Details
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
