import html
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

import feedparser
import requests

from config import Config
from services.market_data import IST, _get_cached, _get_stale_cached, _set_cached

RSS_FEEDS = [
    {
        "url": "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
        "publisher": "Economic Times Markets",
        "default_category": "Indian Market",
    },
    {
        "url": "https://www.livemint.com/rss/markets",
        "publisher": "Mint Markets",
        "default_category": "Indian Market",
    },
    {
        "url": "https://www.moneycontrol.com/rss/marketreports.xml",
        "publisher": "Moneycontrol",
        "default_category": "NSE / BSE",
    },
    {
        "url": "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms",
        "publisher": "Economic Times IPO",
        "default_category": "IPO News",
    },
    {
        "url": "https://news.google.com/rss/search?q=NSE+BSE+RBI+Indian+stock+market&hl=en-IN&gl=IN&ceid=IN:en",
        "publisher": "Google News (India Finance)",
        "default_category": "Economy & RBI",
    },
]


def _clean_html(raw: str, max_len: int = 240) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        text = text[: max_len - 3].rstrip() + "..."
    return text


def _classify_news(title: str, summary: str, default_cat: str) -> str:
    blob = f"{title} {summary}".lower()
    if any(k in blob for k in ("ipo", "listing", "allotment", "gmp", "issue opens")):
        return "IPO News"
    if any(k in blob for k in ("rbi", "repo rate", "mpc", "inflation", "gdp", "fiscal")):
        return "RBI & Economy"
    if any(k in blob for k in ("q1", "q2", "q3", "q4", "quarterly result", "net profit", "ebitda", "dividend", "earnings")):
        return "Corporate Results"
    if "bse" in blob and "nse" not in blob:
        return "BSE News"
    if "nse" in blob or "nifty" in blob:
        return "NSE News"
    if any(k in blob for k in ("bank", "it sector", "pharma", "auto", "fmcg", "metal", "oil", "energy")):
        return "Sector News"
    return default_cat


def fetch_market_news(category: str = "ALL", limit: int = 40) -> Dict[str, Any]:
    cache_key = "indian_market_news_v1"
    cached = _get_cached(cache_key)
    if not cached:
        articles: List[Dict[str, Any]] = []
        seen_titles = set()
        for feed_cfg in RSS_FEEDS:
            try:
                resp = requests.get(
                    feed_cfg["url"],
                    headers={"User-Agent": "StockWiseIndia/1.0 (+educational-research)"},
                    timeout=8,
                )
                if resp.status_code != 200:
                    continue
                parsed = feedparser.parse(resp.content)
                for entry in parsed.entries[:12]:
                    title = _clean_html(entry.get("title", ""), max_len=180)
                    if not title or title.lower() in seen_titles:
                        continue
                    seen_titles.add(title.lower())
                    summary = _clean_html(entry.get("summary", "") or entry.get("description", ""), max_len=240)
                    pub_date = entry.get("published", "") or entry.get("updated", "")
                    link = entry.get("link", "")
                    publisher = feed_cfg["publisher"]
                    if hasattr(entry, "source") and isinstance(entry.source, dict):
                        publisher = entry.source.get("title") or publisher
                    cat = _classify_news(title, summary, feed_cfg["default_category"])
                    articles.append({
                        "title": title,
                        "summary": summary or "Read the full article on the original publisher's website.",
                        "published_at": pub_date or "Recent",
                        "publisher": publisher,
                        "category": cat,
                        "link": link,
                    })
            except Exception:
                continue

        payload = {
            "articles": articles,
            "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
            "data_source": "Public Financial RSS Feeds (ET Markets, Mint, Moneycontrol, Google News India)",
            "is_live_rss": len(articles) > 0,
            "note": "Summaries are brief excerpts with attribution and links to original publishers." if articles else "RSS feeds currently unreachable; please check internet connectivity.",
        }
        if articles:
            _set_cached(cache_key, "news", payload, Config.NEWS_CACHE_TTL, source="RSS Feeds", is_delayed=False)
            cached = payload
        else:
            cached = _get_stale_cached(cache_key) or payload

    articles = cached.get("articles", [])
    if category and category.upper() != "ALL":
        articles = [a for a in articles if category.lower() in a["category"].lower()]

    return {
        **cached,
        "articles": articles[:limit],
        "total_count": len(articles),
    }


def fetch_ipo_data() -> Dict[str, Any]:
    """
    Provides IPO tracker feed architecture.
    Attempts NSE public upcoming/current issues endpoint; since NSE frequently restricts
    automated non-browser requests or requires licensed exchange APIs, clearly falls back
    to labelled DEMO/SAMPLE educational IPO records when unavailable.
    """
    cache_key = "ipo_tracker_v1"
    cached = _get_cached(cache_key)
    if cached:
        return cached

    # Attempt official NSE public API (non-blocking short timeout)
    live_items = []
    try:
        sess = requests.Session()
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "application/json",
            "Referer": "https://www.nseindia.com/market-data/all-upcoming-issues-ipo",
        }
        sess.get("https://www.nseindia.com", headers=headers, timeout=5)
        r = sess.get("https://www.nseindia.com/api/ipo-current-issue", headers=headers, timeout=5)
        if r.status_code == 200:
            data = r.json()
            if isinstance(data, list) and len(data) > 0:
                for row in data[:12]:
                    live_items.append({
                        "company_name": row.get("companyName") or row.get("symbol"),
                        "symbol": row.get("symbol", "N/A"),
                        "status": "Open" if str(row.get("status", "")).lower() == "active" else (row.get("status") or "Upcoming"),
                        "issue_size": row.get("issueSize") or "N/A",
                        "price_band": row.get("issuePrice") or "N/A",
                        "open_date": row.get("issueStartDate") or "N/A",
                        "close_date": row.get("issueEndDate") or "N/A",
                        "listing_date": row.get("listingDate") or "TBA",
                        "lot_size": row.get("lotSize") or "N/A",
                        "subscription": row.get("noOfTime") or "N/A",
                        "listing_performance": "N/A",
                        "overview": f"NSE-listed public issue ({row.get('series', 'EQ')}).",
                        "is_demo": False,
                    })
    except Exception:
        pass

    if live_items:
        payload = {
            "ipos": live_items,
            "is_demo_data": False,
            "data_source": "NSE India Public IPO Feed",
            "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
            "limitation_note": None,
        }
        _set_cached(cache_key, "ipo", payload, 1800, source="NSE India", is_delayed=True)
        return payload

    # Clearly labelled educational DEMO/SAMPLE IPO records
    demo_ipos = [
        {
            "company_name": "Bharat Precision Robotics Ltd. (DEMO)",
            "symbol": "BHARATROBO",
            "status": "Upcoming",
            "issue_size": "₹1,450 Cr",
            "price_band": "₹420 - ₹442",
            "open_date": "2026-12-03",
            "close_date": "2026-12-05",
            "listing_date": "2026-12-10",
            "lot_size": "33 Shares",
            "subscription": "Not Opened Yet",
            "listing_performance": "Pending Listing",
            "overview": "Sample educational IPO record: Industrial automation & robotics supplier serving Indian automotive and electronics plants.",
            "is_demo": True,
        },
        {
            "company_name": "Deccan Clean Energy Grid Ltd. (DEMO)",
            "symbol": "DECCANGRID",
            "status": "Open",
            "issue_size": "₹2,800 Cr",
            "price_band": "₹285 - ₹300",
            "open_date": "2026-11-25",
            "close_date": "2026-11-27",
            "listing_date": "2026-12-02",
            "lot_size": "50 Shares",
            "subscription": "3.42x (QIB: 4.1x, NII: 3.8x, Retail: 2.6x) [DEMO]",
            "listing_performance": "Pending Listing",
            "overview": "Sample educational IPO record: Renewable transmission infrastructure and battery energy storage developer.",
            "is_demo": True,
        },
        {
            "company_name": "Aarav MedTech Diagnostics Ltd. (DEMO)",
            "symbol": "AARAVMED",
            "status": "Open",
            "issue_size": "₹780 Cr",
            "price_band": "₹510 - ₹535",
            "open_date": "2026-11-26",
            "close_date": "2026-11-28",
            "listing_date": "2026-12-03",
            "lot_size": "28 Shares",
            "subscription": "1.85x (Retail: 2.4x) [DEMO]",
            "listing_performance": "Pending Listing",
            "overview": "Sample educational IPO record: Diagnostic pathology chain and point-of-care medical device manufacturer.",
            "is_demo": True,
        },
        {
            "company_name": "Kaveri Cloud Logistics Ltd. (DEMO)",
            "symbol": "KAVERICLOUD",
            "status": "Recently Closed",
            "issue_size": "₹1,120 Cr",
            "price_band": "₹190 - ₹200",
            "open_date": "2026-11-18",
            "close_date": "2026-11-20",
            "listing_date": "2026-11-25",
            "lot_size": "75 Shares",
            "subscription": "14.6x Overall [DEMO]",
            "listing_performance": "+18.5% on Listing (₹237 vs ₹200 issue price) [DEMO]",
            "overview": "Sample educational IPO record: Tech-enabled cold-chain and warehousing platform across Tier-1 & Tier-2 hubs.",
            "is_demo": True,
        },
        {
            "company_name": "Surya FinTech Payments Ltd. (DEMO)",
            "symbol": "SURYAFIN",
            "status": "Recently Closed",
            "issue_size": "₹3,250 Cr",
            "price_band": "₹615 - ₹645",
            "open_date": "2026-11-11",
            "close_date": "2026-11-13",
            "listing_date": "2026-11-19",
            "lot_size": "23 Shares",
            "subscription": "6.15x Overall [DEMO]",
            "listing_performance": "+4.2% on Listing (₹672 vs ₹645 issue price) [DEMO]",
            "overview": "Sample educational IPO record: Merchant payment acquiring and UPI infrastructure provider.",
            "is_demo": True,
        },
    ]

    return {
        "ipos": demo_ipos,
        "is_demo_data": True,
        "data_source": "Sample / Demo Educational Dataset (Live Exchange IPO Feed Unavailable)",
        "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
        "limitation_note": "Official live IPO subscription & DRHP feeds require exchange-authorized or licensed vendor APIs (NSE/BSE/Chittorgarh). Displaying clearly labelled DEMO records for educational walkthrough.",
    }


def fetch_fii_dii_activity() -> Dict[str, Any]:
    """
    Attempts NSE official fiidiiTradeReact endpoint.
    If blocked/unavailable, returns last successfully cached data or a clearly labelled
    historical/demo reference table rather than inventing current daily figures.
    """
    cache_key = "fii_dii_activity_v1"
    cached = _get_cached(cache_key)
    if cached:
        return cached

    try:
        sess = requests.Session()
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "application/json",
            "Referer": "https://www.nseindia.com/reports/fii-dii",
        }
        sess.get("https://www.nseindia.com", headers=headers, timeout=5)
        r = sess.get("https://www.nseindia.com/api/fiidiiTradeReact", headers=headers, timeout=6)
        if r.status_code == 200:
            rows = r.json()
            if isinstance(rows, list) and rows:
                fii_row = next((x for x in rows if "FII" in str(x.get("category", "")).upper()), None)
                dii_row = next((x for x in rows if "DII" in str(x.get("category", "")).upper()), None)
                if fii_row and dii_row:
                    date_str = fii_row.get("date") or datetime.now(IST).strftime("%d-%b-%Y")
                    payload = {
                        "latest_date": date_str,
                        "is_demo_data": False,
                        "data_source": "NSE India (fiidiiTradeReact)",
                        "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
                        "latest": {
                            "fii_buy_cr": float(fii_row.get("buyValue", 0)),
                            "fii_sell_cr": float(fii_row.get("sellValue", 0)),
                            "fii_net_cr": float(fii_row.get("netValue", 0)),
                            "dii_buy_cr": float(dii_row.get("buyValue", 0)),
                            "dii_sell_cr": float(dii_row.get("sellValue", 0)),
                            "dii_net_cr": float(dii_row.get("netValue", 0)),
                        },
                        "history": [
                            {
                                "date": date_str,
                                "fii_buy_cr": float(fii_row.get("buyValue", 0)),
                                "fii_sell_cr": float(fii_row.get("sellValue", 0)),
                                "fii_net_cr": float(fii_row.get("netValue", 0)),
                                "dii_buy_cr": float(dii_row.get("buyValue", 0)),
                                "dii_sell_cr": float(dii_row.get("sellValue", 0)),
                                "dii_net_cr": float(dii_row.get("netValue", 0)),
                            }
                        ],
                        "limitation_note": None,
                    }
                    _set_cached(cache_key, "fiidii", payload, 1800, source="NSE India", is_delayed=True)
                    return payload
    except Exception:
        pass

    stale = _get_stale_cached(cache_key)
    if stale:
        stale["limitation_note"] = f"NSE live FII/DII endpoint currently unreachable. Showing last retrieved data from {stale.get('latest_date')}."
        return stale

    # Clearly labelled educational demo sample (marked with explicit historical/demo label, never presented as today's live activity)
    sample_history = [
        {"date": "Sample Day -9", "fii_buy_cr": 11420.5, "fii_sell_cr": 13180.2, "fii_net_cr": -1759.7, "dii_buy_cr": 12890.4, "dii_sell_cr": 10210.1, "dii_net_cr": 2680.3},
        {"date": "Sample Day -8", "fii_buy_cr": 12950.0, "fii_sell_cr": 12110.8, "fii_net_cr": 839.2, "dii_buy_cr": 11540.6, "dii_sell_cr": 10980.0, "dii_net_cr": 560.6},
        {"date": "Sample Day -7", "fii_buy_cr": 10880.3, "fii_sell_cr": 13450.9, "fii_net_cr": -2570.6, "dii_buy_cr": 13920.1, "dii_sell_cr": 10840.5, "dii_net_cr": 3079.6},
        {"date": "Sample Day -6", "fii_buy_cr": 14120.7, "fii_sell_cr": 12980.4, "fii_net_cr": 1140.3, "dii_buy_cr": 10980.2, "dii_sell_cr": 10410.0, "dii_net_cr": 570.2},
        {"date": "Sample Day -5", "fii_buy_cr": 11900.4, "fii_sell_cr": 12840.6, "fii_net_cr": -940.2, "dii_buy_cr": 12110.8, "dii_sell_cr": 10650.2, "dii_net_cr": 1460.6},
        {"date": "Sample Day -4", "fii_buy_cr": 15210.2, "fii_sell_cr": 13010.5, "fii_net_cr": 2199.7, "dii_buy_cr": 11850.0, "dii_sell_cr": 11220.4, "dii_net_cr": 629.6},
        {"date": "Sample Day -3", "fii_buy_cr": 12340.9, "fii_sell_cr": 13620.1, "fii_net_cr": -1279.2, "dii_buy_cr": 13450.3, "dii_sell_cr": 11410.9, "dii_net_cr": 2039.4},
        {"date": "Sample Day -2", "fii_buy_cr": 13180.6, "fii_sell_cr": 12490.2, "fii_net_cr": 690.4, "dii_buy_cr": 12050.7, "dii_sell_cr": 11180.5, "dii_net_cr": 870.2},
        {"date": "Sample Day -1", "fii_buy_cr": 11640.8, "fii_sell_cr": 12920.3, "fii_net_cr": -1279.5, "dii_buy_cr": 13780.2, "dii_sell_cr": 11620.0, "dii_net_cr": 2160.2},
        {"date": "Sample Latest", "fii_buy_cr": 14380.4, "fii_sell_cr": 13120.0, "fii_net_cr": 1260.4, "dii_buy_cr": 12910.5, "dii_sell_cr": 11490.2, "dii_net_cr": 1420.3},
    ]

    return {
        "latest_date": "DEMO DATASET (Official NSE Feed Unavailable)",
        "is_demo_data": True,
        "data_source": "Sample / Demo Educational Institutional Flow Dataset",
        "fetched_at": datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
        "latest": sample_history[-1],
        "history": sample_history,
        "limitation_note": "NSE India blocks automated non-browser FII/DII API requests in many environments without an authorized data license. Displaying clearly labelled DEMO figures to demonstrate FII/DII cash-market flow analysis.",
    }
