import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";

import DashboardPage from "./pages/DashboardPage";
import StockExplorerPage from "./pages/StockExplorerPage";
import ScreenerPage from "./pages/ScreenerPage";
import StockAnalysisHubPage from "./pages/StockAnalysisHubPage";
import StockDetailPage from "./pages/StockDetailPage";
import ComparePage from "./pages/ComparePage";
import AIAssistantPage from "./pages/AIAssistantPage";
import PortfolioPage from "./pages/PortfolioPage";
import WatchlistPage from "./pages/WatchlistPage";
import PriceAlertsPage from "./pages/PriceAlertsPage";
import IPOTrackerPage from "./pages/IPOTrackerPage";
import NewsPage from "./pages/NewsPage";
import SectorAnalysisPage from "./pages/SectorAnalysisPage";
import FiiDiiPage from "./pages/FiiDiiPage";
import CalculatorsPage from "./pages/CalculatorsPage";
import RiskAssessmentPage from "./pages/RiskAssessmentPage";
import DiversificationPage from "./pages/DiversificationPage";
import PaperTradingPage from "./pages/PaperTradingPage";
import TechnicalAnalysisPage from "./pages/TechnicalAnalysisPage";
import LearningCentrePage from "./pages/LearningCentrePage";
import ProfilePage from "./pages/ProfilePage";
import SettingsPage from "./pages/SettingsPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardPage mode="dashboard" />} />
            <Route path="/market-overview" element={<DashboardPage mode="overview" />} />
            <Route path="/explorer" element={<StockExplorerPage />} />
            <Route path="/screener" element={<ScreenerPage />} />
            <Route path="/analysis" element={<StockAnalysisHubPage />} />
            <Route path="/stocks/:symbol" element={<StockDetailPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/ai-assistant" element={<AIAssistantPage />} />

            <Route path="/portfolio" element={<ProtectedRoute><PortfolioPage /></ProtectedRoute>} />
            <Route path="/watchlist" element={<ProtectedRoute><WatchlistPage /></ProtectedRoute>} />
            <Route path="/alerts" element={<ProtectedRoute><PriceAlertsPage /></ProtectedRoute>} />
            <Route path="/paper-trading" element={<ProtectedRoute><PaperTradingPage /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

            <Route path="/ipo" element={<IPOTrackerPage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/sectors" element={<SectorAnalysisPage />} />
            <Route path="/fii-dii" element={<FiiDiiPage />} />
            <Route path="/calculators" element={<CalculatorsPage />} />
            <Route path="/risk-assessment" element={<RiskAssessmentPage />} />
            <Route path="/diversification" element={<DiversificationPage />} />
            <Route path="/technical-analysis" element={<TechnicalAnalysisPage />} />
            <Route path="/learning" element={<LearningCentrePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
