import os
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pandas as pd

os.environ["STOCKWISE_SKIP_DEFAULT_APP"] = "1"
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, BACKEND_DIR)

from app import create_app  # noqa: E402
from models import Stock, UserSession, db  # noqa: E402
from services import market_data  # noqa: E402
from services.alert_worker import evaluate_price_alerts  # noqa: E402


def _make_ohlcv_df(base_close=1500.0, rows=40):
    dates = pd.date_range(end=pd.Timestamp("2026-11-26"), periods=rows, freq="B")
    closes = [base_close + (i * 2.5) for i in range(rows)]
    return pd.DataFrame(
        {
            "Open": [c - 5 for c in closes],
            "High": [c + 10 for c in closes],
            "Low": [c - 10 for c in closes],
            "Close": closes,
            "Volume": [1250000 + i * 1000 for i in range(rows)],
        },
        index=dates,
    )


def _mock_yf_download(tickers, **kwargs):
    # Support both single ticker and multi-ticker MultiIndex DataFrame
    if isinstance(tickers, str):
        tickers = [tickers]
    frames = {}
    for idx, t in enumerate(tickers):
        frames[t] = _make_ohlcv_df(base_close=1200.0 + (idx % 10) * 100.0, rows=5)
    return pd.concat(frames, axis=1)


class _FakeTicker:
    def __init__(self, symbol):
        self.symbol = symbol
        base = 25000.0 if symbol.startswith("^") else 1600.0
        self._df = _make_ohlcv_df(base_close=base, rows=60)
        self.info = {
            "currentPrice": float(self._df["Close"].iloc[-1]),
            "previousClose": float(self._df["Close"].iloc[-2]),
            "open": float(self._df["Open"].iloc[-1]),
            "dayHigh": float(self._df["High"].iloc[-1]),
            "dayLow": float(self._df["Low"].iloc[-1]),
            "fiftyTwoWeekHigh": float(self._df["High"].max()),
            "fiftyTwoWeekLow": float(self._df["Low"].min()),
            "volume": 2400000,
            "marketCap": 350000 * 1e7,
            "trailingPE": 21.5,
            "forwardPE": 19.2,
            "trailingEps": 74.0,
            "bookValue": 420.0,
            "priceToBook": 3.8,
            "returnOnEquity": 0.22,
            "operatingMargins": 0.24,
            "profitMargins": 0.18,
            "revenueGrowth": 0.14,
            "earningsGrowth": 0.16,
            "dividendYield": 0.018,
            "debtToEquity": 20.0,
            "currentRatio": 1.9,
            "totalRevenue": 95000 * 1e7,
            "netIncomeToCommon": 17000 * 1e7,
            "beta": 0.95,
        }
        self.financials = pd.DataFrame(
            {"2026-03-31": [95000e7, 17000e7, 22000e7], "2025-03-31": [83000e7, 14500e7, 19000e7]},
            index=["Total Revenue", "Net Income", "EBIT"],
        )
        self.quarterly_financials = pd.DataFrame(
            {"2026-09-30": [24000e7, 4500e7], "2026-06-30": [23000e7, 4200e7]},
            index=["Total Revenue", "Net Income"],
        )
        self.balance_sheet = pd.DataFrame(
            {"2026-03-31": [120000e7, 30000e7]},
            index=["Total Assets", "Current Liabilities"],
        )
        self.dividends = pd.Series([15.0, 28.0], index=pd.to_datetime(["2025-07-01", "2026-07-01"]))

    def history(self, **kwargs):
        return self._df


RSS_SAMPLE_XML = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Test Indian Markets</title>
<item>
  <title>NIFTY 50 &amp; SENSEX steady in mock test session</title>
  <link>https://example.com/news/1</link>
  <description>Mocked market summary for unit testing.</description>
  <pubDate>Thu, 26 Nov 2026 10:00:00 GMT</pubDate>
</item>
</channel></rss>"""


class MockedStockWiseTests(unittest.TestCase):
    def setUp(self):
        market_data._MEMORY_CACHE.clear()
        self.tmpdir = tempfile.TemporaryDirectory()
        db_path = os.path.join(self.tmpdir.name, "test_stockwise.db")
        self.app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}",
                "SECRET_KEY": "test-only-random-secret-value-for-mock-tests",
                "CORS_ORIGINS": ["http://127.0.0.1:5173"],
            }
        )
        self.client = self.app.test_client()

        self.patchers = [
            patch("services.market_data.yf.Ticker", side_effect=lambda sym: _FakeTicker(sym)),
            patch("services.market_data.yf.download", side_effect=_mock_yf_download),
            patch("routes.market.yf.Ticker", side_effect=lambda sym: _FakeTicker(sym)),
            patch("services.news_ipo_fiidii.requests.get", side_effect=self._mock_requests_get),
            patch("services.news_ipo_fiidii.requests.Session", side_effect=self._mock_session),
        ]
        for p in self.patchers:
            p.start()

    def tearDown(self):
        for p in self.patchers:
            p.stop()
        market_data._MEMORY_CACHE.clear()
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        self.tmpdir.cleanup()

    @staticmethod
    def _mock_requests_get(url, **kwargs):
        resp = MagicMock()
        resp.status_code = 200
        resp.content = RSS_SAMPLE_XML
        return resp

    @staticmethod
    def _mock_session():
        sess = MagicMock()
        r = MagicMock()
        r.status_code = 403
        sess.get.return_value = r
        return sess

    def _register_and_login(self, email="user1@example.com", username="user_one", password="Password123"):
        r = self.client.post(
            "/api/auth/register",
            json={"email": email, "username": username, "password": password, "full_name": "Test User"},
        )
        self.assertEqual(r.status_code, 201, r.data)
        return r.get_json()["token"]

    def test_01_database_seeding_and_indices(self):
        with self.app.app_context():
            count = Stock.query.count()
            self.assertGreaterEqual(count, 75)
            nifty50_count = Stock.query.filter(Stock.index_memberships.contains("NIFTY 50")).count()
            sensex_count = Stock.query.filter(Stock.index_memberships.contains("SENSEX")).count()
            self.assertGreaterEqual(nifty50_count, 50)
            self.assertGreaterEqual(sensex_count, 30)

        idx1 = self.client.get("/api/market/indices").get_json()
        names = [i["name"] for i in idx1["indices"]]
        self.assertIn("NIFTY Next 50", names)
        self.assertNotIn("Midcap Proxy", " ".join(names))
        self.assertFalse(idx1["is_cached"])
        self.assertIn(idx1["indices"][0]["quote_status"], ("DELAYED", "HISTORICAL"))

        # Second call hits cache and marks CACHED
        idx2 = self.client.get("/api/market/indices").get_json()
        self.assertTrue(idx2["is_cached"])
        self.assertEqual(idx2["indices"][0]["quote_status"], "CACHED")

    def test_02_security_session_hashing_cors_and_isolation(self):
        # Unauthenticated access rejected
        self.assertEqual(self.client.get("/api/portfolio").status_code, 401)
        self.assertEqual(self.client.get("/api/watchlists").status_code, 401)
        self.assertEqual(self.client.get("/api/alerts").status_code, 401)
        self.assertEqual(self.client.get("/api/paper-trading").status_code, 401)

        # CORS restricts disallowed origins
        cors_bad = self.client.get("/api/health", headers={"Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", cors_bad.headers)
        cors_ok = self.client.get("/api/health", headers={"Origin": "http://127.0.0.1:5173"})
        self.assertEqual(cors_ok.headers.get("Access-Control-Allow-Origin"), "http://127.0.0.1:5173")

        tok1 = self._register_and_login("a@example.com", "user_alpha")
        tok2 = self._register_and_login("b@example.com", "user_beta")

        # Raw token must NOT be stored verbatim in DB
        with self.app.app_context():
            sessions = UserSession.query.all()
            self.assertTrue(all(s.token_hash != tok1 and len(s.token_hash) == 64 for s in sessions))

        # User 1 creates transaction & watchlist item; User 2 cannot mutate it
        self.client.post(
            "/api/portfolio/transactions",
            headers={"Authorization": f"Bearer {tok1}"},
            json={"symbol": "TCS", "tx_type": "BUY", "quantity": 5, "price": 3000},
        )
        tx_id = self.client.get("/api/portfolio", headers={"Authorization": f"Bearer {tok1}"}).get_json()["transactions"][0]["id"]
        self.assertEqual(
            self.client.delete(f"/api/portfolio/transactions/{tx_id}", headers={"Authorization": f"Bearer {tok2}"}).status_code,
            404,
        )

    def test_03_dashboard_explorer_analysis_screener_and_compare(self):
        dash = self.client.get("/api/market/dashboard").get_json()
        self.assertEqual(len(dash["indices"]), 5)
        self.assertGreater(len(dash["top_gainers"]), 0)
        self.assertGreater(len(dash["recent_news"]), 0)

        exp = self.client.get("/api/market/stocks?index=SENSEX").get_json()
        self.assertGreaterEqual(exp["count"], 30)

        det = self.client.get("/api/market/stocks/RELIANCE").get_json()
        self.assertEqual(det["symbol"], "RELIANCE")
        self.assertIsNotNone(det["pe_ratio"])
        self.assertIsNotNone(det["roce"])
        self.assertGreater(len(det["statements"]["annual"]), 0)

        tech = self.client.get("/api/market/stocks/RELIANCE/technicals?range=1Y").get_json()
        self.assertIn("rsi14", tech["summary"])
        self.assertIn("r1", tech["support_resistance"])

        scr = self.client.get("/api/market/screener?preset=low_debt&sort_by=pe_ratio&sort_dir=asc").get_json()
        self.assertGreater(scr["total_matched"], 0)
        csv_res = self.client.get("/api/market/screener/export?preset=large_cap")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn(b"Quote Status", csv_res.data)

        cmp_res = self.client.get("/api/market/compare?symbols=TCS,INFY,HDFCBANK").get_json()
        self.assertEqual(len(cmp_res["companies"]), 3)

    def test_04_portfolio_watchlist_alerts_paper_trading_and_learning(self):
        tok = self._register_and_login("trader@example.com", "trader_in")
        hdr = {"Authorization": f"Bearer {tok}"}

        # Portfolio CRUD
        self.assertEqual(
            self.client.post("/api/portfolio/transactions", headers=hdr, json={"symbol": "INFY", "tx_type": "BUY", "quantity": 10, "price": 1500, "brokerage": 20}).status_code,
            201,
        )
        p = self.client.get("/api/portfolio", headers=hdr).get_json()
        self.assertEqual(p["summary"]["holdings_count"], 1)
        tx_id = p["transactions"][0]["id"]
        self.assertEqual(self.client.put(f"/api/portfolio/transactions/{tx_id}", headers=hdr, json={"quantity": 12}).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/portfolio/transactions/{tx_id}", headers=hdr).status_code, 200)

        # Watchlist
        wl_id = self.client.get("/api/watchlists", headers=hdr).get_json()["watchlists"][0]["id"]
        self.assertEqual(self.client.post(f"/api/watchlists/{wl_id}/stocks", headers=hdr, json={"symbol": "TCS"}).status_code, 201)
        self.assertEqual(self.client.delete(f"/api/watchlists/{wl_id}/stocks/TCS", headers=hdr).status_code, 200)

        # Price alerts
        al = self.client.post("/api/alerts", headers=hdr, json={"symbol": "RELIANCE", "condition_type": "ABOVE", "target_value": 100}).get_json()
        with self.app.app_context():
            triggered = evaluate_price_alerts(self.app)
            self.assertGreaterEqual(triggered, 1)
        self.assertEqual(self.client.delete(f"/api/alerts/{al['id']}", headers=hdr).status_code, 200)

        # Paper trading
        self.assertEqual(self.client.post("/api/paper-trading/order", headers=hdr, json={"symbol": "ITC", "tx_type": "BUY", "quantity": 5}).status_code, 201)
        pt = self.client.get("/api/paper-trading", headers=hdr).get_json()
        self.assertTrue(pt["is_simulated"])
        self.assertLess(pt["account"]["cash_balance"], 100000.0)
        self.assertEqual(self.client.post("/api/paper-trading/order", headers=hdr, json={"symbol": "ITC", "tx_type": "SELL", "quantity": 5}).status_code, 201)
        self.assertEqual(self.client.post("/api/paper-trading/reset", headers=hdr).status_code, 200)

        # Learning Centre
        lrn = self.client.get("/api/learning/topics", headers=hdr).get_json()
        self.assertEqual(lrn["total_topics"], 20)
        self.assertEqual(
            self.client.post("/api/learning/progress", headers=hdr, json={"topic_slug": "what-is-nse", "quiz_score": 1, "quiz_total": 1}).status_code,
            200,
        )

    def test_05_calculators_ai_ipo_fiidii_and_news(self):
        sip = self.client.post("/api/calculators/sip", json={"monthly_investment": 5000, "annual_return_pct": 12, "years": 5}).get_json()
        self.assertGreater(sip["maturity_value"], sip["total_invested"])

        brok = self.client.post(
            "/api/calculators/brokerage",
            json={"buy_price": 1000, "sell_price": 1100, "quantity": 10, "stt_rate_pct": 0.1, "dp_charges": 15.93, "financial_year": "FY 2026-27"},
        ).get_json()
        self.assertEqual(brok["financial_year"], "FY 2026-27")
        self.assertEqual(brok["dp_charges"], 15.93)
        self.assertGreater(len(brok["assumptions"]), 3)

        tax = self.client.post(
            "/api/calculators/tax",
            json={"stcg_amount": 50000, "ltcg_amount": 200000, "financial_year": "FY 2023-24 (Legacy)"},
        ).get_json()
        self.assertEqual(tax["stcg_rate_pct"], 15.0)
        self.assertEqual(tax["ltcg_rate_pct"], 10.0)

        # Validation rejects invalid calculator inputs
        self.assertEqual(self.client.post("/api/calculators/sip", json={"monthly_investment": -100, "years": 5}).status_code, 400)

        ai = self.client.post("/api/ai/chat", json={"message": "Compare TCS and Infosys"}).get_json()
        self.assertIn("TCS", ai["answer"])
        self.assertEqual(ai["mode"], "rule-based")

        ipo = self.client.get("/api/market/ipo").get_json()
        self.assertTrue(ipo["is_demo_data"])
        fiidii = self.client.get("/api/market/fii-dii").get_json()
        self.assertTrue(fiidii["is_demo_data"])
        news = self.client.get("/api/market/news").get_json()
        self.assertGreater(len(news["articles"]), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
