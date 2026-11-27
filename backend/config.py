import os
import secrets
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
ROOT_DIR = os.path.abspath(os.path.join(BASE_DIR, ".."))

load_dotenv(os.path.join(ROOT_DIR, ".env"))
load_dotenv(os.path.join(BASE_DIR, ".env"))

_FLASK_ENV = os.getenv("FLASK_ENV", "development").lower()
_ENV_SECRET = os.getenv("SECRET_KEY", "").strip()
_PLACEHOLDER_SECRETS = {
    "",
    "change-this-to-a-secure-random-string-in-production",
    "stockwise-india-dev-secret-key-change-me",
}

if _FLASK_ENV == "production" and _ENV_SECRET in _PLACEHOLDER_SECRETS:
    raise RuntimeError(
        "SECRET_KEY environment variable must be set to a strong random value when FLASK_ENV=production."
    )


class Config:
    FLASK_ENV = _FLASK_ENV
    SECRET_KEY = _ENV_SECRET if _ENV_SECRET not in _PLACEHOLDER_SECRETS else secrets.token_hex(32)
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{os.path.join(BASE_DIR, 'stockwise.db')}",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Strict CORS allowlist (comma-separated origins)
    CORS_ORIGINS = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173").split(",")
        if o.strip()
    ]
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

    # AI Provider config (never exposed to frontend)
    AI_PROVIDER = os.getenv("AI_PROVIDER", "openai").lower()
    LLM_API_KEY = os.getenv("LLM_API_KEY", "").strip()
    LLM_MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")
    LLM_API_BASE = os.getenv("LLM_API_BASE", "").strip()

    # Cache & polling intervals
    MARKET_CACHE_TTL = int(os.getenv("MARKET_CACHE_TTL_SECONDS", "300"))
    INTRADAY_CACHE_TTL = int(os.getenv("INTRADAY_CACHE_TTL_SECONDS", "120"))
    NEWS_CACHE_TTL = int(os.getenv("NEWS_CACHE_TTL_SECONDS", "600"))
    ALERT_POLL_INTERVAL = int(os.getenv("ALERT_POLL_INTERVAL_SECONDS", "90"))

    # Optional third-party keys
    NEWS_API_KEY = os.getenv("NEWS_API_KEY", "").strip()
    ALPHA_VANTAGE_API_KEY = os.getenv("ALPHA_VANTAGE_API_KEY", "").strip()
