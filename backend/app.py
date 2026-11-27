import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from sqlalchemy import text
from werkzeug.security import generate_password_hash

from config import Config
from models import Stock, User, db
from routes.auth import auth_bp, provision_user_defaults
from routes.market import market_bp
from routes.user_features import user_bp
from services.alert_worker import start_alert_scheduler
from services.stock_universe import DEFAULT_STOCKS


def _ensure_schema_upgrades():
    """Safely add newly introduced columns if running against an older SQLite database."""
    try:
        cols = {row[1] for row in db.session.execute(text("PRAGMA table_info(stocks)")).fetchall()}
        if cols and "index_memberships" not in cols:
            db.session.execute(text("ALTER TABLE stocks ADD COLUMN index_memberships VARCHAR(120) DEFAULT ''"))
            db.session.commit()

        sess_cols = {row[1] for row in db.session.execute(text("PRAGMA table_info(user_sessions)")).fetchall()}
        if sess_cols and "token_hash" not in sess_cols:
            db.session.execute(text("DROP TABLE user_sessions"))
            db.session.commit()
            db.create_all()
    except Exception:
        db.session.rollback()


def seed_database():
    for item in DEFAULT_STOCKS:
        existing = Stock.query.filter_by(symbol=item["symbol"]).first()
        if not existing:
            db.session.add(Stock(**item))
        elif not existing.is_user_added:
            existing.nse_symbol = item["nse_symbol"]
            existing.bse_symbol = item["bse_symbol"]
            existing.bse_code = item["bse_code"]
            existing.name = item["name"]
            existing.sector = item["sector"]
            existing.industry = item["industry"]
            existing.cap_category = item["cap_category"]
            existing.index_memberships = item.get("index_memberships", "")
            existing.headquarters = item["headquarters"]
            existing.website = item["website"]
            existing.description = item["description"]

    # Optional pre-seeded educational demo account for quick evaluation
    demo_email = "demo@stockwise.in"
    if not User.query.filter_by(email=demo_email).first():
        demo_user = User(
            email=demo_email,
            username="demo_investor",
            password_hash=generate_password_hash("Demo@123"),
        )
        db.session.add(demo_user)
        db.session.flush()
        provision_user_defaults(demo_user, full_name="Demo Investor")

    db.session.commit()


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", Config.CORS_ORIGINS)}},
        supports_credentials=True,
    )
    db.init_app(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(market_bp)
    app.register_blueprint(user_bp)

    @app.after_request
    def apply_security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.path.startswith("/api/auth"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "ok",
            "service": "StockWise India API",
            "ai_mode": "llm" if Config.LLM_API_KEY else "rule-based",
        })

    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"error": "Endpoint not found."}), 404

    @app.errorhandler(500)
    def internal_error(_err):
        return jsonify({"error": "An unexpected server error occurred."}), 500

    with app.app_context():
        db.create_all()
        _ensure_schema_upgrades()
        seed_database()

    if not app.config.get("TESTING"):
        if os.environ.get("WERKZEUG_RUN_MAIN") == "true" or os.environ.get("FLASK_ENV") != "development":
            try:
                start_alert_scheduler(app)
            except Exception:
                pass

    return app


if __name__ == "__main__":
    app = create_app()
    try:
        start_alert_scheduler(app)
    except Exception:
        pass
    app.run(host="127.0.0.1", port=5000, debug=False)
elif os.environ.get("STOCKWISE_SKIP_DEFAULT_APP") != "1":
    app = create_app()
