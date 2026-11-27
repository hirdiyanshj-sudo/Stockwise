import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn, TrendingUp } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || "/";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setBusy(true);
    try {
      await login("demo@stockwise.in", "Demo@123");
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Demo login failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-8 card-surface p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-2">
        <div className="h-11 w-11 mx-auto rounded-xl bg-emerald-600 text-white flex items-center justify-center">
          <TrendingUp className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold">Sign in to StockWise India</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Access your personal portfolio, watchlists, price alerts, and ₹1,00,000 paper trading account.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium mb-1">Email or Username</label>
          <input
            type="text"
            required
            className="input-field"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or username"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Password</label>
          <input
            type="password"
            required
            className="input-field"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full">
          <LogIn className="h-4 w-4" />
          {busy ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <button onClick={handleDemoLogin} disabled={busy} className="btn-secondary w-full text-xs">
          Use Pre-Seeded Demo Investor Account (demo@stockwise.in)
        </button>
        <p className="text-center text-xs text-slate-500">
          New to StockWise India?{" "}
          <Link to="/register" className="text-emerald-500 font-medium hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
