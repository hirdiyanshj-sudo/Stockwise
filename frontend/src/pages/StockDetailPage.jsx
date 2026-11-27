import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ExternalLink, ShieldAlert, Star, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import DataBadge from "../components/DataBadge";
import StockChart from "../components/StockChart";
import { formatCrores, formatINR, formatNum, formatPct } from "../utils/formatters";

const RATIO_HELP = {
  "P/E Ratio": "Share Price divided by EPS. Always compare against sector peers and earnings growth, never in isolation.",
  "Forward P/E": "Price relative to consensus estimated next-12-month EPS.",
  "EPS": "Earnings Per Share: net profit attributable to each equity share.",
  "Book Value": "Net accounting equity value per share.",
  "Price-to-Book": "Share price relative to Book Value per share (widely watched in banking/financials).",
  "ROE": "Return on Equity: net profit as a % of shareholders' equity.",
  "ROCE": "Return on Capital Employed: EBIT / (Total Assets - Current Liabilities).",
  "Debt / Equity": "Total debt relative to shareholders' equity; lower generally implies lower solvency risk.",
  "Current Ratio": "Current Assets / Current Liabilities; >1.0 indicates short-term liquidity coverage.",
  "Operating Margin": "Operating profit (EBIT) as a % of revenue.",
  "Profit Margin": "Net profit as a % of revenue.",
  "Dividend Yield": "Annual dividend per share as a % of current market price.",
};

export default function StockDetailPage() {
  const { symbol = "RELIANCE" } = useParams();
  const { user, exchange } = useAuth();
  const navigate = useNavigate();

  const [selectedSymbol, setSelectedSymbol] = useState(symbol.toUpperCase());
  const [universe, setUniverse] = useState([]);
  const [detail, setDetail] = useState(null);
  const [history, setHistory] = useState(null);
  const [range, setRange] = useState("1Y");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setSelectedSymbol(symbol.toUpperCase());
  }, [symbol]);

  useEffect(() => {
    api.get(`/market/stocks?exchange=${exchange}`).then((res) => setUniverse(res.stocks || [])).catch(() => {});
  }, [exchange]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/market/stocks/${selectedSymbol}?exchange=${exchange}`),
      api.get(`/market/stocks/${selectedSymbol}/history?range=${range}&exchange=${exchange}`),
    ])
      .then(([d, h]) => {
        setDetail(d);
        setHistory(h);
      })
      .finally(() => setLoading(false));
  }, [selectedSymbol, exchange]);

  const handleRangeChange = async (newRange) => {
    setRange(newRange);
    try {
      const h = await api.get(`/market/stocks/${selectedSymbol}/history?range=${newRange}&exchange=${exchange}`);
      setHistory(h);
    } catch {}
  };

  const addWatch = async () => {
    if (!user) return navigate("/login");
    try {
      const wl = await api.get("/watchlists");
      if (wl.watchlists?.length) {
        const res = await api.post(`/watchlists/${wl.watchlists[0].id}/stocks`, { symbol: selectedSymbol });
        setToast(res.message);
        setTimeout(() => setToast(""), 3000);
      }
    } catch {}
  };

  if (loading && !detail) {
    return <div className="card-surface p-8 text-center text-sm text-slate-500">Loading company profile & fundamentals...</div>;
  }

  const pos = (detail?.pct_change || 0) >= 0;
  const metrics = [
    ["Market Cap", formatCrores(detail?.market_cap_cr)],
    ["P/E Ratio", formatNum(detail?.pe_ratio, 2, "x")],
    ["Forward P/E", formatNum(detail?.forward_pe, 2, "x")],
    ["EPS", formatINR(detail?.eps)],
    ["Book Value", formatINR(detail?.book_value)],
    ["Price-to-Book", formatNum(detail?.pb_ratio, 2, "x")],
    ["ROE", formatNum(detail?.roe, 2, "%")],
    ["ROCE", formatNum(detail?.roce, 2, "%")],
    ["Debt / Equity", formatNum(detail?.debt_to_equity, 2)],
    ["Current Ratio", formatNum(detail?.current_ratio, 2)],
    ["Revenue (TTM)", formatCrores(detail?.revenue_cr)],
    ["Net Profit (TTM)", formatCrores(detail?.net_profit_cr)],
    ["Operating Margin", formatNum(detail?.operating_margin, 2, "%")],
    ["Profit Margin", formatNum(detail?.profit_margin, 2, "%")],
    ["Revenue Growth", formatNum(detail?.revenue_growth, 2, "%")],
    ["Profit Growth", formatNum(detail?.profit_growth, 2, "%")],
    ["Dividend Yield", formatNum(detail?.dividend_yield, 2, "%")],
    ["Beta", formatNum(detail?.beta, 2)],
  ];

  return (
    <div className="space-y-6">
      {/* Stock Selector & Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 card-surface p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{detail?.name}</h1>
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 text-xs font-mono font-semibold">
              {detail?.nse_symbol}
            </span>
            {detail?.bse_code && (
              <span className="px-2.5 py-0.5 rounded-md bg-slate-200 dark:bg-navy-800 text-xs font-mono">
                BSE: {detail.bse_code}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {detail?.sector} • {detail?.industry} • {detail?.cap_category} • HQ: {detail?.headquarters}
          </div>
          <DataBadge timestamp={detail?.data_timestamp} source={detail?.data_source} isDelayed />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <div className="text-2xl font-bold font-mono">{formatINR(detail?.price)}</div>
            <div className={`text-xs font-semibold font-mono ${pos ? "text-emerald-500" : "text-red-500"}`}>
              {detail?.change >= 0 ? "+" : ""}{formatNum(detail?.change)} ({formatPct(detail?.pct_change)})
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedSymbol}
              onChange={(e) => navigate(`/stocks/${e.target.value}`)}
              className="input-field w-40 text-xs"
            >
              {universe.map((u) => (
                <option key={u.symbol} value={u.symbol}>{u.symbol} — {u.name.slice(0, 18)}</option>
              ))}
            </select>
            <button onClick={addWatch} className="btn-secondary text-xs">
              <Star className="h-3.5 w-3.5 text-amber-400" />
              Watchlist
            </button>
            <Link to={`/technical-analysis?symbol=${selectedSymbol}`} className="btn-primary text-xs">
              <TrendingUp className="h-3.5 w-3.5" />
              Technicals
            </Link>
          </div>
        </div>
      </div>

      {toast && <div className="p-3 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-medium">{toast}</div>}

      {/* Interactive Chart */}
      <div className="card-surface p-5">
        <StockChart
          candles={history?.candles || []}
          range={range}
          onRangeChange={handleRangeChange}
          frequency={history?.frequency}
          timestamp={history?.data_timestamp}
          note={history?.note}
        />
      </div>

      {/* Company Overview & Fundamental Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-5 space-y-3">
          <h2 className="text-sm font-bold">Company Profile</h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{detail?.description}</p>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">52W High / Low</span><span className="font-mono">{formatINR(detail?.fifty_two_week_high)} / {formatINR(detail?.fifty_two_week_low)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Day High / Low</span><span className="font-mono">{formatINR(detail?.day_high)} / {formatINR(detail?.day_low)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Previous Close</span><span className="font-mono">{formatINR(detail?.previous_close)}</span></div>
            {detail?.website && (
              <a href={detail.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-500 hover:underline pt-1">
                Official Website <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Fundamental Ratios & Financial Metrics</h2>
            <span className="text-[11px] text-slate-400">Unavailable metrics shown as N/A</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {metrics.map(([label, val]) => (
              <div key={label} className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800" title={RATIO_HELP[label] || ""}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                <div className="text-sm font-bold font-mono mt-0.5">{val}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Annual & Quarterly Financial Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5 space-y-3">
          <h2 className="text-sm font-bold">Annual Financial Results (₹ Crores)</h2>
          {detail?.statements?.annual?.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={detail.statements.annual}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="revenue_cr" name="Revenue (₹ Cr)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="net_profit_cr" name="Net Profit (₹ Cr)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Annual statement data unavailable from Yahoo Finance feed for this ticker.</p>
          )}
        </div>

        <div className="card-surface p-5 space-y-3">
          <h2 className="text-sm font-bold">Quarterly Results & Recent Dividends</h2>
          {detail?.statements?.quarterly?.length ? (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={detail.statements.quarterly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: "12px" }} />
                  <Bar dataKey="revenue_cr" name="Revenue (₹ Cr)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="net_profit_cr" name="Net Profit (₹ Cr)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Quarterly data unavailable.</p>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold mb-1.5">Recent Dividend History</div>
            {detail?.statements?.dividends?.length ? (
              <div className="flex flex-wrap gap-2">
                {detail.statements.dividends.slice(0, 6).map((d, i) => (
                  <span key={i} className="text-[11px] font-mono px-2 py-1 rounded bg-slate-100 dark:bg-navy-850 border border-slate-200 dark:border-slate-700">
                    {d.date}: ₹{d.amount}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No recent dividend records returned.</p>
            )}
          </div>
        </div>
      </div>

      {/* Strengths, Weaknesses, Risks & Industry Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            Fundamental Strengths, Watchpoints & Risks
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <div className="font-semibold text-emerald-500 mb-1">Fundamental Strengths</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                {(detail?.analysis?.strengths?.length ? detail.analysis.strengths : ["See available ratio metrics above."]).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-amber-500 mb-1">Potential Weaknesses</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                {(detail?.analysis?.weaknesses?.length ? detail.analysis.weaknesses : ["No major ratio flags triggered from available metrics."]).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-red-500 mb-1">Risk Factors</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                {(detail?.analysis?.risks || []).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          </div>
        </div>

        <div className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Industry Peer Comparison ({detail?.sector})</h2>
            <Link to={`/compare?symbols=${[selectedSymbol, ...(detail?.peers?.slice(0, 2).map((p) => p.symbol) || [])].join(",")}`} className="text-xs text-emerald-500 hover:underline">
              Full Compare →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 text-left">Peer</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">P/E</th>
                  <th className="py-2 text-right">ROE</th>
                  <th className="py-2 text-right">D/E</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(detail?.peers || []).map((p) => (
                  <tr key={p.symbol}>
                    <td className="py-2">
                      <Link to={`/stocks/${p.symbol}`} className="font-semibold hover:text-emerald-500">{p.symbol}</Link>
                    </td>
                    <td className="py-2 text-right font-mono">{formatINR(p.price)}</td>
                    <td className="py-2 text-right font-mono">{formatNum(p.pe_ratio, 2, "x")}</td>
                    <td className="py-2 text-right font-mono">{formatNum(p.roe, 2, "%")}</td>
                    <td className="py-2 text-right font-mono">{formatNum(p.debt_to_equity, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
