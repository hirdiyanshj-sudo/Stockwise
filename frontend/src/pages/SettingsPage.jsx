import React, { useState } from "react";
import { Settings } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function SettingsPage() {
  const { user, setUser, theme, setTheme, exchange, setExchange } = useAuth();
  const [prefs, setPrefs] = useState({
    theme: user?.preferences?.theme || theme,
    default_chart_type: user?.preferences?.default_chart_type || "candlestick",
    default_timeframe: user?.preferences?.default_timeframe || "1Y",
    default_exchange: user?.preferences?.default_exchange || exchange,
    polling_interval_sec: user?.preferences?.polling_interval_sec || 90,
    show_educational_tips: user?.preferences?.show_educational_tips ?? true,
  });
  const [msg, setMsg] = useState("");

  const save = async (e) => {
    e.preventDefault();
    setTheme(prefs.theme);
    setExchange(prefs.default_exchange);
    if (user) {
      const res = await api.put("/auth/preferences", prefs);
      setUser(res.user);
      setMsg(res.message);
    } else {
      setMsg("Local display preferences updated.");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Settings className="h-5 w-5 text-emerald-500" />
          Platform Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Customize theme, default exchange, chart defaults, and alert polling preferences.</p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs">{msg}</div>}

      <form onSubmit={save} className="card-surface p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block mb-1">Appearance Theme</label>
            <select className="input-field" value={prefs.theme} onChange={(e) => setPrefs({ ...prefs, theme: e.target.value })}>
              <option value="dark">Dark (Navy / Black)</option>
              <option value="light">Light</option>
            </select>
          </div>
          <div>
            <label className="block mb-1">Default Stock Exchange</label>
            <select className="input-field" value={prefs.default_exchange} onChange={(e) => setPrefs({ ...prefs, default_exchange: e.target.value })}>
              <option value="NSE">NSE (.NS)</option>
              <option value="BSE">BSE (.BO)</option>
            </select>
          </div>
          <div>
            <label className="block mb-1">Default Chart Style</label>
            <select className="input-field" value={prefs.default_chart_type} onChange={(e) => setPrefs({ ...prefs, default_chart_type: e.target.value })}>
              <option value="candlestick">Candlestick</option>
              <option value="line">Line</option>
              <option value="area">Area</option>
            </select>
          </div>
          <div>
            <label className="block mb-1">Default Chart Timeframe</label>
            <select className="input-field" value={prefs.default_timeframe} onChange={(e) => setPrefs({ ...prefs, default_timeframe: e.target.value })}>
              {["1D", "5D", "1M", "6M", "1Y", "5Y", "MAX"].map((tf) => <option key={tf} value={tf}>{tf}</option>)}
            </select>
          </div>
          <div>
            <label className="block mb-1">Alert Polling Interval (seconds)</label>
            <input type="number" min="30" max="600" className="input-field" value={prefs.polling_interval_sec} onChange={(e) => setPrefs({ ...prefs, polling_interval_sec: Number(e.target.value) })} />
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input
              type="checkbox"
              id="tips"
              checked={prefs.show_educational_tips}
              onChange={(e) => setPrefs({ ...prefs, show_educational_tips: e.target.checked })}
            />
            <label htmlFor="tips">Show educational tooltips & methodology notes</label>
          </div>
        </div>
        <button type="submit" className="btn-primary">Save Settings</button>
      </form>
    </div>
  );
}
