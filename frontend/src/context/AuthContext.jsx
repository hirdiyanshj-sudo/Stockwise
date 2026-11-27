import React, { createContext, useContext, useEffect, useState } from "react";
import { api, clearLegacyToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem("stockwise_theme") || "dark");
  const [exchange, setExchange] = useState(() => localStorage.getItem("stockwise_exchange") || "NSE");

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("stockwise_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("stockwise_exchange", exchange);
  }, [exchange]);

  const refreshUser = async () => {
    clearLegacyToken();
    try {
      const res = await api.get("/auth/me");
      setUser(res.user);
      if (res.user?.preferences?.theme) setTheme(res.user.preferences.theme);
      if (res.user?.preferences?.default_exchange) setExchange(res.user.preferences.default_exchange);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (identifier, password) => {
    const res = await api.post("/auth/login", { identifier, password });
    setUser(res.user);
    if (res.user?.preferences?.theme) setTheme(res.user.preferences.theme);
    return res.user;
  };

  const register = async (payload) => {
    const res = await api.post("/auth/register", payload);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout", {});
    } catch {
      // ignore
    }
    clearLegacyToken();
    setUser(null);
  };

  const toggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (user) {
      try {
        const res = await api.put("/auth/preferences", { theme: next });
        setUser(res.user);
      } catch {
        // ignore
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        theme,
        setTheme,
        toggleTheme,
        exchange,
        setExchange,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
