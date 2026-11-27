import React, { useEffect, useState } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { api } from "../api/client";
import DataBadge from "../components/DataBadge";

export default function IPOTrackerPage() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("ALL");

  useEffect(() => {
    api.get("/market/ipo").then(setData).catch(() => {});
  }, []);

  const ipos = (data?.ipos || []).filter((i) => tab === "ALL" || i.status.toLowerCase() === tab.toLowerCase());
  const isDemo = Boolean(data?.is_demo_data);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-500" />
            Indian IPO Tracker
            {isDemo && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-500 border border-amber-500/40 font-bold">
                DEMO / SAMPLE
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track upcoming, currently open, and recently closed NSE/BSE public issues.
          </p>
        </div>
        <DataBadge timestamp={data?.fetched_at} source={data?.data_source} isDemo={isDemo} isDelayed />
      </div>

      {(isDemo || data?.limitation_note) && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <div className="font-bold uppercase tracking-wide">Sample / Demo Educational Dataset — Not Live Market Information</div>
            <p className="mt-0.5">{data?.limitation_note}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {["ALL", "Open", "Upcoming", "Recently Closed"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              tab === t ? "bg-emerald-600 text-white border-emerald-600" : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {t === "ALL" ? "All IPOs" : t}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {ipos.map((ipo, idx) => (
          <div key={idx} className="card-surface p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold flex flex-wrap items-center gap-2">
                  <span>{ipo.company_name}</span>
                  {(ipo.is_demo || isDemo) && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-bold">DEMO</span>
                  )}
                </h2>
                <div className="text-xs text-slate-500 font-mono">Symbol: {ipo.symbol}</div>
              </div>
              <span
                className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                  ipo.status === "Open"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : ipo.status === "Upcoming"
                    ? "bg-sky-500/15 text-sky-400"
                    : "bg-slate-500/15 text-slate-400"
                }`}
              >
                {ipo.status}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{ipo.overview}</p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1">
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Issue Size</div><div className="font-semibold">{ipo.issue_size}</div></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Price Band</div><div className="font-semibold">{ipo.price_band}</div></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Lot Size</div><div className="font-semibold">{ipo.lot_size}</div></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Open Date</div><div className="font-mono">{ipo.open_date}</div></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Close Date</div><div className="font-mono">{ipo.close_date}</div></div>
              <div className="p-2 rounded bg-slate-50 dark:bg-navy-850"><div className="text-[10px] text-slate-400">Listing Date</div><div className="font-mono">{ipo.listing_date}</div></div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div><strong>Subscription:</strong> {ipo.subscription}</div>
              <div><strong>Listing Performance:</strong> {ipo.listing_performance}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
