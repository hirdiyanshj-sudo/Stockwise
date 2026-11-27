import React, { useEffect, useState } from "react";
import { ExternalLink, Newspaper } from "lucide-react";
import { api } from "../api/client";
import DataBadge from "../components/DataBadge";

const CATEGORIES = ["ALL", "NSE News", "BSE News", "Corporate Results", "IPO News", "RBI & Economy", "Sector News"];

export default function NewsPage() {
  const [data, setData] = useState(null);
  const [cat, setCat] = useState("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/market/news?category=${encodeURIComponent(cat)}&limit=40`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [cat]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Newspaper className="h-5 w-5 text-emerald-500" />
            Indian Stock Market News
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{data?.note || "Curated headlines & brief excerpts from public Indian financial RSS feeds."}</p>
        </div>
        <DataBadge timestamp={data?.fetched_at} source={data?.data_source} isDelayed={false} />
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              cat === c ? "bg-emerald-600 text-white border-emerald-600" : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {c === "ALL" ? "All Market News" : c}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card-surface p-8 text-center text-xs text-slate-500">Fetching latest RSS feeds...</div>
      ) : !(data?.articles?.length) ? (
        <div className="card-surface p-8 text-center text-xs text-slate-500">No articles found in this category right now.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.articles.map((a, idx) => (
            <div key={idx} className="card-surface p-4 flex flex-col justify-between gap-3 hover:border-emerald-500/40 transition">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-medium">{a.category}</span>
                  <span className="text-slate-400">{a.publisher}</span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{a.title}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{a.summary}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <span className="text-slate-400">{a.published_at}</span>
                <a href={a.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-500 hover:underline font-medium">
                  Read Original <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
