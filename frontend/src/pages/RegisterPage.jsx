import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ full_name: "", username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(form);
      navigate("/");
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-8 card-surface p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="text-xl font-bold">Create StockWise Account</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Includes personal portfolio tracker, watchlists, alerts & ₹1,00,000 paper trading balance.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium mb-1">Full Name</label>
          <input
            type="text"
            className="input-field"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            placeholder="Aarav Sharma"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Username</label>
          <input
            type="text"
            required
            className="input-field"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="aarav_investor"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Email</label>
          <input
            type="email"
            required
            className="input-field"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="aarav@example.com"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Password (min 6 chars)</label>
          <input
            type="password"
            required
            minLength={6}
            className="input-field"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="••••••••"
          />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full">
          <UserPlus className="h-4 w-4" />
          {busy ? "Creating account..." : "Create Account"}
        </button>
      </form>

      <p className="text-center text-xs text-slate-500">
        Already have an account?{" "}
        <Link to="/login" className="text-emerald-500 font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
