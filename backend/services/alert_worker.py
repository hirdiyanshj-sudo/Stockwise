from datetime import datetime, timezone
from apscheduler.schedulers.background import BackgroundScheduler

from config import Config
from models import Notification, PriceAlert, Stock, db
from services.market_data import fetch_batch_quotes

_scheduler = None


def evaluate_price_alerts(app) -> int:
    """Check all active untriggered PriceAlerts against latest available market quotes."""
    triggered_count = 0
    with app.app_context():
        active_alerts = PriceAlert.query.filter_by(is_active=True, is_triggered=False).all()
        if not active_alerts:
            return 0

        stock_ids = {a.stock_id for a in active_alerts}
        stocks = Stock.query.filter(Stock.id.in_(stock_ids)).all()
        quotes = fetch_batch_quotes(stocks, exchange="NSE")

        now = datetime.now(timezone.utc)
        for alert in active_alerts:
            if not alert.stock:
                continue
            q = quotes.get(alert.stock.symbol)
            if not q or q.get("price") is None:
                continue

            price = float(q["price"])
            pct = float(q.get("pct_change") or 0.0)
            hit = False

            if alert.condition_type == "ABOVE" and price >= alert.target_value:
                hit = True
            elif alert.condition_type == "BELOW" and price <= alert.target_value:
                hit = True
            elif alert.condition_type == "PCT_CHANGE_UP" and pct >= alert.target_value:
                hit = True
            elif alert.condition_type == "PCT_CHANGE_DOWN" and pct <= -abs(alert.target_value):
                hit = True

            if hit:
                alert.is_triggered = True
                alert.is_active = False
                alert.triggered_price = price
                alert.triggered_at = now

                notif = Notification(
                    user_id=alert.user_id,
                    title=f"Price Alert Triggered: {alert.stock.symbol}",
                    message=(
                        f"{alert.stock.symbol} matched condition {alert.condition_type} {alert.target_value} "
                        f"at latest available price ₹{price} ({pct:+.2f}%) via delayed polling."
                    ),
                    category="ALERT",
                    link="/alerts",
                )
                db.session.add(notif)
                triggered_count += 1

        if triggered_count:
            db.session.commit()
    return triggered_count


def start_alert_scheduler(app):
    global _scheduler
    if _scheduler is not None:
        return _scheduler
    _scheduler = BackgroundScheduler(daemon=True)
    _scheduler.add_job(
        func=lambda: evaluate_price_alerts(app),
        trigger="interval",
        seconds=max(30, Config.ALERT_POLL_INTERVAL),
        id="price_alert_poller",
        replace_existing=True,
    )
    _scheduler.start()
    return _scheduler
