import React, { useState } from "react";
import { User } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.profile?.full_name || "",
    phone: user?.profile?.phone || "",
    bio: user?.profile?.bio || "",
    experience_level: user?.profile?.experience_level || "Beginner",
    risk_profile: user?.profile?.risk_profile || "Moderate",
    investment_goal: user?.profile?.investment_goal || "Long-term Wealth Creation",
    preferred_exchange: user?.profile?.preferred_exchange || "NSE",
  });
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      const res = await api.put("/auth/profile", form);
      setUser(res.user);
      setMsg(res.message);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const updatePassword = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      const res = await api.put("/auth/password", pw);
      setPw({ current_password: "", new_password: "" });
      setMsg(res.message);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <User className="h-5 w-5 text-emerald-500" />
          User Profile
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Account: <strong>{user?.username}</strong> ({user?.email})
        </p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-red-500/15 text-red-500 text-xs">{err}</div>}

      <form onSubmit={saveProfile} className="card-surface p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold">Investor Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="block mb-1">Full Name</label><input className="input-field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
          <div><label className="block mb-1">Phone (Optional)</label><input className="input-field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div>
            <label className="block mb-1">Experience Level</label>
            <select className="input-field" value={form.experience_level} onChange={(e) => setForm({ ...form, experience_level: e.target.value })}>
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Experienced</option>
            </select>
          </div>
          <div>
            <label className="block mb-1">Risk Profile</label>
            <select className="input-field" value={form.risk_profile} onChange={(e) => setForm({ ...form, risk_profile: e.target.value })}>
              <option>Conservative</option>
              <option>Moderate</option>
              <option>Aggressive</option>
            </select>
          </div>
          <div><label className="block mb-1">Investment Goal</label><input className="input-field" value={form.investment_goal} onChange={(e) => setForm({ ...form, investment_goal: e.target.value })} /></div>
          <div>
            <label className="block mb-1">Preferred Exchange</label>
            <select className="input-field" value={form.preferred_exchange} onChange={(e) => setForm({ ...form, preferred_exchange: e.target.value })}>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
          </div>
        </div>
        <div><label className="block mb-1">Bio / Research Focus</label><textarea rows={3} className="input-field" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
        <button type="submit" className="btn-primary">Save Profile</button>
      </form>

      <form onSubmit={updatePassword} className="card-surface p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold">Security & Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="block mb-1">Current Password</label><input type="password" required className="input-field" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></div>
          <div><label className="block mb-1">New Password (min 6 chars)</label><input type="password" required minLength={6} className="input-field" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></div>
        </div>
        <button type="submit" className="btn-secondary">Update Password</button>
      </form>
    </div>
  );
}
