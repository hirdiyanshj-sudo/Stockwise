"""
Live external connectivity tests (Yahoo Finance & public financial RSS feeds).
Run explicitly when online to verify upstream feed availability.
"""
import os
import sys
import tempfile
import unittest

os.environ["STOCKWISE_SKIP_DEFAULT_APP"] = "1"
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, BACKEND_DIR)

from app import create_app  # noqa: E402
from models import db  # noqa: E402
from services import market_data  # noqa: E402


class LiveConnectivityTests(unittest.TestCase):
    def setUp(self):
        market_data._MEMORY_CACHE.clear()
        self.tmpdir = tempfile.TemporaryDirectory()
        db_path = os.path.join(self.tmpdir.name, "live_test.db")
        self.app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}",
                "SECRET_KEY": "live-connectivity-test-secret",
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        self.tmpdir.cleanup()

    def test_live_indices_including_nifty_next_50(self):
        res = self.client.get("/api/market/indices?refresh=true")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(len(data["indices"]), 5)
        for idx in data["indices"]:
            self.assertTrue(idx["available"], f"Index {idx['name']} ({idx['symbol']}) unavailable")
            self.assertIsNotNone(idx["value"])

    def test_live_stock_fundamentals_and_news(self):
        rel = self.client.get("/api/market/stocks/RELIANCE").get_json()
        self.assertIsNotNone(rel["price"])
        news = self.client.get("/api/market/news?limit=5").get_json()
        self.assertGreater(len(news["articles"]), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
