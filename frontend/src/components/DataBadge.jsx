import React from "react";
import { Clock, Database, AlertTriangle } from "lucide-react";

const STATUS_STYLES = {
  LIVE: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  DELAYED: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  HISTORICAL: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  CACHED: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  UNAVAILABLE: "bg-red-500/15 text-red-400 border-red-500/30",
};

export function QuoteStatusPill({ status }) {
  if (!status) return null;
  const cls = STATUS_STYLES[status] || STATUS_STYLES.DELAYED;
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${cls}`}>
      {status}
    </span>
  );
}

export default function DataBadge({
  timestamp,
  source = "yfinance (Yahoo Finance)",
  isDelayed = true,
  isCached = false,
  isDemo = false,
  quoteStatus = null,
}) {
  const derivedStatus = quoteStatus || (isCached ? "CACHED" : isDelayed ? "DELAYED" : "LIVE");
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {isDemo ? (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 font-semibold">
          <AlertTriangle className="h-3.5 w-3.5" />
          DEMO / SAMPLE DATA (NOT LIVE)
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-200/70 dark:bg-navy-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 font-medium">
          <Database className="h-3.5 w-3.5 text-emerald-500" />
          <span>{source}</span>
          <QuoteStatusPill status={derivedStatus} />
        </span>
      )}
      {timestamp && (
        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <Clock className="h-3.5 w-3.5" />
          {timestamp}
        </span>
      )}
    </div>
  );
}
