from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    last_login = db.Column(db.DateTime(timezone=True), nullable=True)

    profile = db.relationship("UserProfile", backref="user", uselist=False, cascade="all, delete-orphan")
    preferences = db.relationship("UserPreference", backref="user", uselist=False, cascade="all, delete-orphan")
    sessions = db.relationship("UserSession", backref="user", cascade="all, delete-orphan")
    watchlists = db.relationship("Watchlist", backref="user", cascade="all, delete-orphan")
    portfolios = db.relationship("Portfolio", backref="user", cascade="all, delete-orphan")
    price_alerts = db.relationship("PriceAlert", backref="user", cascade="all, delete-orphan")
    paper_account = db.relationship("PaperTradingAccount", backref="user", uselist=False, cascade="all, delete-orphan")
    learning_progress = db.relationship("LearningProgress", backref="user", cascade="all, delete-orphan")
    notifications = db.relationship("Notification", backref="user", cascade="all, delete-orphan")


class UserProfile(db.Model):
    __tablename__ = "user_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    full_name = db.Column(db.String(120), default="")
    phone = db.Column(db.String(30), default="")
    bio = db.Column(db.Text, default="")
    experience_level = db.Column(db.String(40), default="Beginner")
    risk_profile = db.Column(db.String(40), default="Moderate")
    investment_goal = db.Column(db.String(120), default="Long-term Wealth Creation")
    preferred_exchange = db.Column(db.String(10), default="NSE")
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class UserSession(db.Model):
    __tablename__ = "user_sessions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    token_hash = db.Column(db.String(128), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class UserPreference(db.Model):
    __tablename__ = "user_preferences"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    theme = db.Column(db.String(16), default="dark")
    default_chart_type = db.Column(db.String(20), default="candlestick")
    default_timeframe = db.Column(db.String(10), default="1Y")
    default_exchange = db.Column(db.String(10), default="NSE")
    polling_interval_sec = db.Column(db.Integer, default=90)
    show_educational_tips = db.Column(db.Boolean, default=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Stock(db.Model):
    __tablename__ = "stocks"

    id = db.Column(db.Integer, primary_key=True)
    symbol = db.Column(db.String(32), unique=True, nullable=False, index=True)
    nse_symbol = db.Column(db.String(40), unique=True, nullable=True, index=True)
    bse_symbol = db.Column(db.String(40), nullable=True)
    bse_code = db.Column(db.String(20), nullable=True)
    name = db.Column(db.String(200), nullable=False, index=True)
    sector = db.Column(db.String(80), nullable=False, index=True)
    industry = db.Column(db.String(120), default="")
    cap_category = db.Column(db.String(30), default="Large Cap")
    index_memberships = db.Column(db.String(120), default="")
    headquarters = db.Column(db.String(120), default="India")
    website = db.Column(db.String(200), default="")
    description = db.Column(db.Text, default="")
    is_user_added = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)


class MarketCache(db.Model):
    __tablename__ = "market_cache"

    id = db.Column(db.Integer, primary_key=True)
    cache_key = db.Column(db.String(160), unique=True, nullable=False, index=True)
    data_type = db.Column(db.String(40), nullable=False)
    payload_json = db.Column(db.Text, nullable=False)
    source = db.Column(db.String(120), default="yfinance")
    is_delayed = db.Column(db.Boolean, default=True)
    fetched_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)


class Watchlist(db.Model):
    __tablename__ = "watchlists"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(200), default="")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    items = db.relationship("WatchlistStock", backref="watchlist", cascade="all, delete-orphan")


class WatchlistStock(db.Model):
    __tablename__ = "watchlist_stocks"

    id = db.Column(db.Integer, primary_key=True)
    watchlist_id = db.Column(db.Integer, db.ForeignKey("watchlists.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    added_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    stock = db.relationship("Stock")
    __table_args__ = (db.UniqueConstraint("watchlist_id", "stock_id", name="uq_watchlist_stock"),)


class Portfolio(db.Model):
    __tablename__ = "portfolios"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    name = db.Column(db.String(80), nullable=False, default="Primary Portfolio")
    description = db.Column(db.String(255), default="")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    transactions = db.relationship("PortfolioTransaction", backref="portfolio", cascade="all, delete-orphan")
    holdings = db.relationship("PortfolioHolding", backref="portfolio", cascade="all, delete-orphan")


class PortfolioTransaction(db.Model):
    __tablename__ = "portfolio_transactions"

    id = db.Column(db.Integer, primary_key=True)
    portfolio_id = db.Column(db.Integer, db.ForeignKey("portfolios.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    tx_type = db.Column(db.String(10), nullable=False)  # BUY or SELL
    exchange = db.Column(db.String(10), default="NSE")
    quantity = db.Column(db.Float, nullable=False)
    price = db.Column(db.Float, nullable=False)
    brokerage = db.Column(db.Float, default=0.0)
    taxes_charges = db.Column(db.Float, default=0.0)
    tx_date = db.Column(db.String(20), nullable=False)
    notes = db.Column(db.String(255), default="")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    stock = db.relationship("Stock")


class PortfolioHolding(db.Model):
    __tablename__ = "portfolio_holdings"

    id = db.Column(db.Integer, primary_key=True)
    portfolio_id = db.Column(db.Integer, db.ForeignKey("portfolios.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    quantity = db.Column(db.Float, default=0.0, nullable=False)
    avg_buy_price = db.Column(db.Float, default=0.0, nullable=False)
    total_invested = db.Column(db.Float, default=0.0, nullable=False)
    realised_pnl = db.Column(db.Float, default=0.0, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    stock = db.relationship("Stock")
    __table_args__ = (db.UniqueConstraint("portfolio_id", "stock_id", name="uq_portfolio_stock"),)


class PriceAlert(db.Model):
    __tablename__ = "price_alerts"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    condition_type = db.Column(db.String(30), nullable=False)  # ABOVE, BELOW, PCT_CHANGE_UP, PCT_CHANGE_DOWN
    target_value = db.Column(db.Float, nullable=False)
    reference_price = db.Column(db.Float, nullable=True)
    note = db.Column(db.String(200), default="")
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    is_triggered = db.Column(db.Boolean, default=False, nullable=False)
    triggered_price = db.Column(db.Float, nullable=True)
    triggered_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    stock = db.relationship("Stock")


class PaperTradingAccount(db.Model):
    __tablename__ = "paper_trading_accounts"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    initial_balance = db.Column(db.Float, default=100000.0, nullable=False)
    cash_balance = db.Column(db.Float, default=100000.0, nullable=False)
    reset_count = db.Column(db.Integer, default=0, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    holdings = db.relationship("PaperTradingHolding", backref="account", cascade="all, delete-orphan")
    transactions = db.relationship("PaperTradingTransaction", backref="account", cascade="all, delete-orphan")


class PaperTradingHolding(db.Model):
    __tablename__ = "paper_trading_holdings"

    id = db.Column(db.Integer, primary_key=True)
    account_id = db.Column(db.Integer, db.ForeignKey("paper_trading_accounts.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    quantity = db.Column(db.Float, default=0.0, nullable=False)
    avg_price = db.Column(db.Float, default=0.0, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    stock = db.relationship("Stock")
    __table_args__ = (db.UniqueConstraint("account_id", "stock_id", name="uq_paper_holding"),)


class PaperTradingTransaction(db.Model):
    __tablename__ = "paper_trading_transactions"

    id = db.Column(db.Integer, primary_key=True)
    account_id = db.Column(db.Integer, db.ForeignKey("paper_trading_accounts.id"), nullable=False, index=True)
    stock_id = db.Column(db.Integer, db.ForeignKey("stocks.id"), nullable=False, index=True)
    tx_type = db.Column(db.String(10), nullable=False)  # BUY or SELL
    quantity = db.Column(db.Float, nullable=False)
    price = db.Column(db.Float, nullable=False)
    total_amount = db.Column(db.Float, nullable=False)
    is_simulated = db.Column(db.Boolean, default=True, nullable=False)
    price_source_timestamp = db.Column(db.String(64), default="")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    stock = db.relationship("Stock")


class LearningProgress(db.Model):
    __tablename__ = "learning_progress"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    topic_slug = db.Column(db.String(80), nullable=False)
    completed = db.Column(db.Boolean, default=False, nullable=False)
    quiz_score = db.Column(db.Integer, nullable=True)
    quiz_total = db.Column(db.Integer, nullable=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    __table_args__ = (db.UniqueConstraint("user_id", "topic_slug", name="uq_user_topic"),)


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(30), default="SYSTEM")
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    link = db.Column(db.String(120), default="/alerts")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)
