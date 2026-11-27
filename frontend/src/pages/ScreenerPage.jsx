import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Filter, RefreshCw, RotateCcw } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { QuoteStatusPill } from "../components/DataBadge";
import { formatCrores, formatINR, formatNum, formatPct } from "../utils/formatters";

const PRESETS = [
  { id: "", label: "All Stocks" },
  { id: "undervalued", label: "Undervalued (Multi-Factor)" },
  { id: "high_roe", label: "High ROE (>=18%)" },
  { id: "low_debt", label: "Low Debt (<=0.35)" },
  { id: "dividend", label: "Dividend Paying (>=1.5%)" },
  { id: "high_growth", label: "High Growth (>=12%)" },
  { id: "large_cap", label: "Large Cap" },
  { id: "mid_cap", label: "Mid Cap" },
  { id: "small_cap", label: "Small Cap" },
];

const SECTORS = [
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

const INITIAL_FILTERS = {
  preset: "",
  sector: "ALL",
  cap: "ALL",
  min_price: "",
  max_price: "",
  min_mcap: "",
  max_pe: "",
  min_eps: "",
  min_roe: "",
  min_roce: "",
  max_de: "",
  min_div: "",
  min_rev_growth: "",
  min_profit_growth: "",
  sort_by: "market_cap_cr",
  sort_dir: "desc",
};

export default function ScreenerPage() {
  const { exchange } = useAuth();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [rows, setRows] = useState([]);
  const [note, setNote] = useState("");
  const [isCached, setIsCached] = useState(false);
  const [loading, setLoading] = useState(true);

  const buildQuery = (f = filters, refresh = false) => {
    const params = new URLSearchParams({ exchange, sort_by: f.sort_by, sort_dir: f.sort_dir });
    if (refresh) params.set("refresh", "true");
    Object.entries(f).forEach(([k, v]) => {
      if (v !== "" && v !== "ALL" && k !== "sort_by" && k !== "sort_dir") {
        params.set(k, v);
      }
    });
    return params.toString();
  };

  const runScreener = async (f = filters, refresh = false) => {
    setLoading(true);
    try {
      const res = await api.get(`/market/screener?${buildQuery(f, refresh)}`);
      setRows(res.stocks || []);
      setNote(res.undervalued_note || "");
      setIsCached(Boolean(res.is_cached));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runScreener(filters, false);
  }, [exchange]);

  const applyPreset = (presetId) => {
    const next = { ...INITIAL_FILTERS, preset: presetId };
    setFilters(next);
    runScreener(next, false);
  };

  const handleSort = (col) => {
    const dir = filters.sort_by === col && filters.sort_dir === "desc" ? "asc" : "desc";
    const next = { ...filters, sort_by: col, sort_dir: dir };
    setFilters(next);
    runScreener(next, false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Indian Stock Screener</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Filter NSE & BSE equities by valuation, profitability, leverage, and growth. {note}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => runScreener(filters, true)} className="btn-secondary text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {isCached ? "Refresh Cache" : "Refresh"}
          </button>
          <a href={`/api/market/screener/export?${buildQuery()}`} className="btn-secondary text-xs shrink-0">
            <Download className="h-4 w-4" />
            Export CSV ({rows.length})
          </a>
        </div>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition border ${
              filters.preset === p.id
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Filter Grid */}
      <div className="card-surface p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Sector</label>
            <select value={filters.sector} onChange={(e) => setFilters({ ...filters, sector: e.target.value })} className="input-field py-1.5 text-xs">
              <option value="ALL">All Sectors</option>
              {SECTORS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min Price (₹)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_price} onChange={(e) => setFilters({ ...filters, min_price: e.target.value })} placeholder="0" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Price (₹)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.max_price} onChange={(e) => setFilters({ ...filters, max_price: e.target.value })} placeholder="10000" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min M.Cap (₹ Cr)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_mcap} onChange={(e) => setFilters({ ...filters, min_mcap: e.target.value })} placeholder="5000" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max P/E Ratio</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.max_pe} onChange={(e) => setFilters({ ...filters, max_pe: e.target.value })} placeholder="35" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min EPS (₹)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_eps} onChange={(e) => setFilters({ ...filters, min_eps: e.target.value })} placeholder="10" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min ROE (%)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_roe} onChange={(e) => setFilters({ ...filters, min_roe: e.target.value })} placeholder="15" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min ROCE (%)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_roce} onChange={(e) => setFilters({ ...filters, min_roce: e.target.value })} placeholder="12" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Debt/Equity</label>
            <input type="number" step="0.1" className="input-field py-1.5 text-xs" value={filters.max_de} onChange={(e) => setFilters({ ...filters, max_de: e.target.value })} placeholder="0.8" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min Div Yield (%)</label>
            <input type="number" step="0.1" className="input-field py-1.5 text-xs" value={filters.min_div} onChange={(e) => setFilters({ ...filters, min_div: e.target.value })} placeholder="1.0" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min Rev Growth (%)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_rev_growth} onChange={(e) => setFilters({ ...filters, min_rev_growth: e.target.value })} placeholder="10" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Min Profit Gr (%)</label>
            <input type="number" className="input-field py-1.5 text-xs" value={filters.min_profit_growth} onChange={(e) => setFilters({ ...filters, min_profit_growth: e.target.value })} placeholder="10" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => runScreener(filters, false)} className="btn-primary text-xs">
            <Filter className="h-3.5 w-3.5" />
            Apply Filters
          </button>
          <button
            onClick={() => {
              setFilters(INITIAL_FILTERS);
              runScreener(INITIAL_FILTERS, false);
            }}
            className="btn-secondary text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Results Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-navy-850 text-slate-500">
              <tr>
                <th className="py-3 px-4 text-left">Company</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("price")}>Price</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("pct_change")}>Chg %</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("market_cap_cr")}>M.Cap</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("pe_ratio")}>P/E</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("roe")}>ROE %</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("debt_to_equity")}>D/E</th>
                <th className="py-3 px-3 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("dividend_yield")}>Div %</th>
                <th className="py-3 px-4 text-right cursor-pointer hover:text-emerald-500" onClick={() => handleSort("revenue_growth")}>Rev Gr %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-500">Screening stocks concurrently across fundamentals...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-500">No stocks matched these filter criteria.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.symbol} className="hover:bg-slate-50 dark:hover:bg-navy-850/60">
                    <td className="py-2.5 px-4">
                      <Link to={`/stocks/${r.symbol}`} className="font-semibold hover:text-emerald-500">{r.symbol}</Link>
                      <div className="text-[11px] text-slate-500">{r.sector} • {r.cap_category}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div>{formatINR(r.price)}</div>
                      <QuoteStatusPill status={r.quote_status} />
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono font-semibold ${(r.pct_change || 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {formatPct(r.pct_change)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatCrores(r.market_cap_cr)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatNum(r.pe_ratio, 1, "x")}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatNum(r.roe, 1, "%")}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatNum(r.debt_to_equity, 2)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatNum(r.dividend_yield, 2, "%")}</td>
                    <td className="py-2.5 px-4 text-right font-mono">{formatNum(r.revenue_growth, 1, "%")}</td>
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
