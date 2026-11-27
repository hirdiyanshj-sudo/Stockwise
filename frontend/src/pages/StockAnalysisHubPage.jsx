import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Award, Info } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatINR, formatPct } from "../utils/formatters";

export default function StockAnalysisHubPage() {
  const { exchange } = useAuth();
  const [data, setData] = useState(null);
  const [category, setCategory] = useState("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/market/recommendations?exchange=${exchange}&category=${encodeURIComponent(category)}`)
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [exchange, category]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold">Educational Stock Analysis & Research Classification</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Transparent algorithmic scoring based on fundamental ratios, leverage, growth, and volatility. Not certified investment advice.
        </p>
      </div>

      {/* Methodology & Warning Banner */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 space-y-1.5">
        <div className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="h-4 w-4" />
          Educational Methodology & Mandatory Risk Warning
        </div>
        <p>{data?.disclaimer || "Educational classification only — NOT certified investment advice."}</p>
        <p className="text-[11px] opacity-90">
          <strong>Fundamental Score (0–100):</strong> Weighted across ROE (25%), Debt/Equity (20%), Revenue Growth (20%), Operating Margin (15%), Profit Growth (10%), and Dividend Yield (10%).{" "}
          <strong>Risk Score (10–95):</strong> Adjusts baseline equity risk (30) for Market Cap tier, Beta volatility, Leverage, High P/E (&gt;50x), and negative growth.
        </p>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {["ALL", ...(data?.categories || [])].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              category === cat
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {cat === "ALL" ? "All Categories" : cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card-surface p-8 text-center text-sm text-slate-500">Computing fundamental & risk scores...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(data?.recommendations || []).map((item) => (
            <div key={item.symbol} className="card-surface p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/stocks/${item.symbol}`} className="text-base font-bold hover:text-emerald-500">
                      {item.name} ({item.symbol})
                    </Link>
                    <div className="text-xs text-slate-500">
                      {item.sector} • {item.cap_category} • {formatINR(item.price)} ({formatPct(item.pct_change)})
                    </div>
                  </div>
                  <Link to={`/stocks/${item.symbol}`} className="btn-secondary text-[11px] px-2.5 py-1">
                    Full Profile
                  </Link>
                </div>

                {/* Scores */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-emerald-500" /> Fundamental Score
                    </div>
                    <div className="text-lg font-bold font-mono text-emerald-500">
                      {item.fundamental_score !== null ? `${item.fundamental_score}/100` : "N/A"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Info className="h-3.5 w-3.5 text-amber-500" /> Risk Score
                    </div>
                    <div className="text-lg font-bold font-mono text-amber-500">{item.risk_score}/100</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {item.categories.map((c) => (
                    <span
                      key={c}
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        c.includes("Risk") || c.includes("Volatility")
                          ? "bg-red-500/15 text-red-400"
                          : "bg-emerald-500/15 text-emerald-400"
                      }`}
                    >
                      {c}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.summary}</p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  <div><strong className="text-slate-700 dark:text-slate-200">Valuation:</strong> {item.valuation_info}</div>
                  <div><strong className="text-slate-700 dark:text-slate-200">Growth:</strong> {item.growth_info}</div>
                  <div><strong className="text-slate-700 dark:text-slate-200">Health:</strong> {item.financial_health}</div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                <div className="text-red-500 font-medium">Risks: {item.potential_risks.join("; ")}</div>
                <div className="flex justify-between text-slate-400">
                  <span>{item.risk_warning}</span>
                  <span>Data: {item.data_timestamp || "N/A"}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
