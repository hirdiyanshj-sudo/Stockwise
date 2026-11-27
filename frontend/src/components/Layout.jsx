import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Calculator,
  Compass,
  Filter,
  GitCompare,
  Landmark,
  Layers,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  PieChart,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
  Sun,
  TrendingUp,
  User,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";

export const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/market-overview", label: "Market Overview", icon: Activity },
  { to: "/explorer", label: "Stock Explorer", icon: Compass },
  { to: "/screener", label: "Stock Screener", icon: Filter },
  { to: "/analysis", label: "Stock Analysis", icon: BarChart3 },
  { to: "/compare", label: "Compare Companies", icon: GitCompare },
  { to: "/ai-assistant", label: "AI Assistant", icon: Bot },
  { to: "/portfolio", label: "My Portfolio", icon: Briefcase },
  { to: "/watchlist", label: "Watchlist", icon: Star },
  { to: "/alerts", label: "Price Alerts", icon: Bell },
  { to: "/ipo", label: "IPO Tracker", icon: Sparkles },
  { to: "/news", label: "Market News", icon: Newspaper },
  { to: "/sectors", label: "Sector Analysis", icon: Layers },
  { to: "/fii-dii", label: "FII/DII Activity", icon: Landmark },
  { to: "/calculators", label: "Investment Calculators", icon: Calculator },
  { to: "/risk-assessment", label: "Risk Assessment", icon: ShieldAlert },
  { to: "/diversification", label: "Diversification", icon: PieChart },
  { to: "/paper-trading", label: "Paper Trading", icon: Wallet },
  { to: "/technical-analysis", label: "Technical Analysis", icon: LineChart },
  { to: "/learning", label: "Learning Centre", icon: BookOpen },
  { to: "/profile", label: "User Profile", icon: User },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Layout() {
  const { user, theme, toggleTheme, exchange, setExchange, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [allStocks, setAllStocks] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get(`/market/stocks?exchange=${exchange}`).then((res) => {
      setAllStocks(res.stocks || []);
    }).catch(() => {});
  }, [exchange]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    api.get("/auth/notifications").then((res) => {
      setNotifications(res.notifications || []);
      setUnreadCount(res.unread_count || 0);
    }).catch(() => {});
  }, [user]);

  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearchResults(
      allStocks
        .filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
        .slice(0, 6)
    );
  }, [searchQuery, allStocks]);

  const markAllRead = async () => {
    try {
      await api.post("/auth/notifications/read", {});
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {}
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-navy-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-slate-800/80 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight leading-none">StockWise India</div>
              <div className="text-[11px] text-emerald-500 font-medium mt-0.5">NSE & BSE Research</div>
            </div>
          </Link>
          <button
            className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition ${
                    isActive
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800/70 hover:text-slate-900 dark:hover:text-slate-100"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5 text-amber-500 font-medium mb-1">
            <Building2 className="h-3.5 w-3.5" />
            Educational Platform
          </div>
          Market quotes via yfinance are delayed/historical.
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-navy-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search NSE/BSE stocks (e.g., RELIANCE, TCS, HDFCBANK)..."
                className="input-field pl-9 py-1.5 text-xs sm:text-sm"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-navy-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden z-50">
                  {searchResults.map((s) => (
                    <button
                      key={s.symbol}
                      onClick={() => {
                        setSearchQuery("");
                        setSearchResults([]);
                        navigate(`/stocks/${s.symbol}`);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-navy-800 flex items-center justify-between text-xs border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                    >
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{s.symbol}</span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">{s.name}</span>
                      </div>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-300">
                        {s.sector}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Exchange Toggle */}
            <div className="hidden sm:flex items-center bg-slate-100 dark:bg-navy-850 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
              {["NSE", "BSE"].map((ex) => (
                <button
                  key={ex}
                  onClick={() => setExchange(ex)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    exchange === ex
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              title="Toggle light/dark theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-navy-800 transition"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-navy-800 transition"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-navy-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    {user && unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-[11px] text-emerald-500 hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {!user ? (
                      <div className="p-4 text-xs text-slate-500">Sign in to receive price alert notifications.</div>
                    ) : notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`p-3 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-navy-800 ${
                            !n.is_read ? "bg-emerald-500/5" : ""
                          }`}
                        >
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{n.title}</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile / Auth */}
            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-navy-800 text-xs font-medium"
                >
                  <div className="h-6 w-6 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[11px]">
                    {user.username?.[0]?.toUpperCase() || "U"}
                  </div>
                  <span className="hidden md:inline">{user.username}</span>
                </Link>
                <button
                  onClick={logout}
                  title="Logout"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-red-500/10 hover:text-red-500 transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/login" className="btn-primary text-xs px-3 py-1.5">
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Main Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Legal Disclaimer Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-navy-900 px-4 lg:px-6 py-5 mt-8">
          <div className="max-w-[1600px] mx-auto space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <p className="leading-relaxed">
              <strong className="text-slate-700 dark:text-slate-300">Investment Disclaimer:</strong>{" "}
              StockWise India is an educational stock market analysis and portfolio tracking platform. Information provided is for educational and informational purposes only and does not constitute investment advice. Stock market investments are subject to market risks. Past performance does not guarantee future returns. Always conduct independent research before making investment decisions.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
              <span>
                Data Attribution: Market quotes & fundamentals powered by Yahoo Finance (`yfinance`, delayed/historical); news excerpts attributed to respective RSS publishers (ET Markets, Mint, Moneycontrol).
              </span>
              <span>© {new Date().getFullYear()} StockWise India • Educational FinTech Platform</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
