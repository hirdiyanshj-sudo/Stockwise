# StockWise India — NSE & BSE Investment Research Platform

StockWise India is a full-stack educational Indian equity (NSE & BSE) research, fundamental & technical analysis, stock screening, portfolio tracking, and paper trading web application.

> **Investment Disclaimer:** StockWise India is an educational stock market analysis and portfolio tracking platform. Information provided is for educational and informational purposes only and does not constitute investment advice. Stock market investments are subject to market risks. Past performance does not guarantee future returns. Always conduct independent research before making investment decisions.

---

## Key Features
- **Main Dashboard & Market Overview:** Benchmark indices (`NIFTY 50`, `SENSEX`, `NIFTY Bank`, `NIFTY IT`, `NIFTY Next 50` via `^NSMIDCP`), market status (IST), quote freshness status (`DELAYED`, `HISTORICAL`, `CACHED`, `UNAVAILABLE`), top gainers/losers, most active/trending movers, sector performance, and Indian financial RSS news.
- **Expanded Stock Explorer:** Covers all **NIFTY 50** constituents, all **SENSEX 30** constituents, and additional popular NSE/BSE Large, Mid, and Small Cap stocks (80+ verified symbols), plus user-added symbols verified via `yfinance`.
- **Interactive Charts & Technical Studio:** TradingView Lightweight Charts (Candlestick, Line, Area, Volume) for `1D`–`MAX` ranges, SMA (20/50/200), EMA (12/26/50), Bollinger Bands, RSI(14), MACD, and Pivot Support/Resistance levels.
- **Fundamental Analysis & Screener:** Multi-factor screener with concurrent cached retrieval, 8 presets, sorting, and CSV export. Missing ratios always show `N/A`.
- **Compare Companies, AI Assistant & Recommendations:** Side-by-side 2–4 company comparison, configurable LLM / grounded rule-based **StockWise AI**, and transparent educational scoring.
- **Personal Tools (Auth-Protected):** Portfolio Manager (CRUD transactions, weighted cost, realised/unrealised P&L), Multi-Watchlists, Scheduled Price Alerts, Portfolio Diversification Analyser, ₹1,00,000 Paper Trading Simulator, Risk Assessment, and 20-topic Learning Centre.
- **Investment Calculators:** SIP, Lump Sum, CAGR, configurable NSE/BSE Brokerage & Statutory Charges (STT, Exchange, SEBI, IPFT, Stamp Duty, GST, DP), and FY-selectable Capital Gains Tax (STCG/LTCG).

---

## Data Sources, Security & Limitations
- **Market Data:** Uses Yahoo Finance (`yfinance`) — quotes are **delayed or latest-close historical** (never presented as direct exchange live ticks).
- **IPO Tracker & FII/DII Activity:** Attempts NSE public endpoints; when restricted without a licensed API, displays clearly labelled **DEMO / SAMPLE** datasets.
- **Security:** SHA-256 hashed session tokens stored in SQLite, `HttpOnly` `SameSite=Lax` cookies, restricted CORS allowlist (`CORS_ORIGINS`), security response headers, and required `SECRET_KEY` when `FLASK_ENV=production`.

---

## Windows Installation & Execution Instructions

### Prerequisites
1. **Python 3.10+** — Download from https://www.python.org/downloads/ (check **"Add Python to PATH"**).
2. **Node.js LTS (18+ / 20+ / 22+)** — Download from https://nodejs.org/.

### Option A: One-Click Windows Launcher (Recommended)
Double-click **`Start StockWise India.bat`** in the project root folder.
- Checks that Python and Node.js are installed.
- Detects missing `backend\.venv` or `frontend\node_modules` and offers to install them automatically.
- Starts the Flask backend (`http://127.0.0.1:5000`) — which automatically creates `backend\stockwise.db` and seeds the stock catalog and demo account (`demo@stockwise.in` / `Demo@123`).
- Starts the Vite frontend (`http://127.0.0.1:5173`) and opens it in your browser.
- Double-click **`Stop StockWise India.bat`** anytime to shut down both servers.

### Option B: Manual Windows PowerShell Setup

#### 1. Environment Configuration (Optional)
```powershell
copy .env.example .env
```
Edit `.env` to set a strong `SECRET_KEY` (required if `FLASK_ENV=production`), `CORS_ORIGINS`, or an optional `LLM_API_KEY`.

#### 2. Backend Setup (Terminal 1)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```
The database (`backend\stockwise.db`) is created and seeded automatically on first launch.

#### 3. Frontend Setup (Terminal 2)
> Note: If PowerShell restricts `.ps1` scripts (`npm.ps1`), use `npm.cmd`.
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open **http://127.0.0.1:5173/** in your browser.

#### 4. Production Frontend Build
```powershell
cd frontend
npm.cmd run build
```

---

## Running Automated Tests
1. **Offline Mocked Functional & Security Suite (no internet required):**
   ```powershell
   backend\.venv\Scripts\python.exe backend\tests\test_app_mocked.py
   ```
2. **Live External Connectivity Suite (requires internet):**
   ```powershell
   backend\.venv\Scripts\python.exe backend\tests\test_live_connectivity.py
   ```
