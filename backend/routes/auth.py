import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import Blueprint, current_app, g, jsonify, make_response, request
from werkzeug.security import check_password_hash, generate_password_hash

from models import (
    Notification,
    PaperTradingAccount,
    Portfolio,
    User,
    UserPreference,
    UserProfile,
    UserSession,
    Watchlist,
    db,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,40}$")


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _extract_token() -> str:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return request.cookies.get("sw_token", "").strip()


def get_current_user():
    raw_token = _extract_token()
    if not raw_token:
        return None
    sess = UserSession.query.filter_by(token_hash=_hash_token(raw_token)).first()
    if not sess:
        return None
    exp = sess.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        db.session.delete(sess)
        db.session.commit()
        return None
    return sess.user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user or not user.is_active:
            return jsonify({"error": "Authentication required. Please log in."}), 401
        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper


def _serialize_user(user: User):
    profile = user.profile
    prefs = user.preferences
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login": user.last_login.isoformat() if user.last_login else None,
        "profile": {
            "full_name": profile.full_name if profile else "",
            "phone": profile.phone if profile else "",
            "bio": profile.bio if profile else "",
            "experience_level": profile.experience_level if profile else "Beginner",
            "risk_profile": profile.risk_profile if profile else "Moderate",
            "investment_goal": profile.investment_goal if profile else "Long-term Wealth Creation",
            "preferred_exchange": profile.preferred_exchange if profile else "NSE",
        },
        "preferences": {
            "theme": prefs.theme if prefs else "dark",
            "default_chart_type": prefs.default_chart_type if prefs else "candlestick",
            "default_timeframe": prefs.default_timeframe if prefs else "1Y",
            "default_exchange": prefs.default_exchange if prefs else "NSE",
            "polling_interval_sec": prefs.polling_interval_sec if prefs else 90,
            "show_educational_tips": prefs.show_educational_tips if prefs else True,
        },
    }


def provision_user_defaults(user: User, full_name: str = ""):
    if not user.profile:
        db.session.add(UserProfile(user_id=user.id, full_name=full_name or user.username))
    if not user.preferences:
        db.session.add(UserPreference(user_id=user.id))
    if not Watchlist.query.filter_by(user_id=user.id).first():
        db.session.add(Watchlist(user_id=user.id, name="My Watchlist", description="Default NSE/BSE watchlist"))
    if not Portfolio.query.filter_by(user_id=user.id).first():
        db.session.add(Portfolio(user_id=user.id, name="Primary Portfolio", description="Personal equity holdings tracker"))
    if not PaperTradingAccount.query.filter_by(user_id=user.id).first():
        db.session.add(PaperTradingAccount(user_id=user.id, initial_balance=100000.0, cash_balance=100000.0))
    db.session.add(
        Notification(
            user_id=user.id,
            title="Welcome to StockWise India",
            message="Explore NSE/BSE analytics, ₹1,00,000 Paper Trading, Stock Screener, and StockWise AI. Educational use only.",
            category="SYSTEM",
            link="/learning",
        )
    )


def _issue_session_cookie(resp, raw_token: str):
    resp.set_cookie(
        "sw_token",
        raw_token,
        httponly=True,
        samesite="Lax",
        secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
        max_age=7 * 86400,
    )
    return resp


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()[:120]

    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if not USERNAME_RE.match(username):
        return jsonify({"error": "Username must be 3-40 characters (letters, numbers, _, ., -)."}), 400
    if len(password) < 6 or len(password) > 128:
        return jsonify({"error": "Password must be between 6 and 128 characters."}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409
    if User.query.filter_by(username=username).first():
        return jsonify({"error": "This username is already taken."}), 409

    user = User(
        email=email,
        username=username,
        password_hash=generate_password_hash(password),
        last_login=datetime.now(timezone.utc),
    )
    db.session.add(user)
    db.session.flush()
    provision_user_defaults(user, full_name=full_name)

    raw_token = secrets.token_urlsafe(48)
    sess = UserSession(
        user_id=user.id,
        token_hash=_hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.session.add(sess)
    db.session.commit()

    resp = make_response(jsonify({"token": raw_token, "user": _serialize_user(user)}), 201)
    return _issue_session_cookie(resp, raw_token)


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("email") or data.get("username") or data.get("identifier") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Email/username and password are required."}), 400

    user = User.query.filter(
        (User.email == identifier.lower()) | (User.username == identifier)
    ).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid credentials."}), 401

    user.last_login = datetime.now(timezone.utc)
    raw_token = secrets.token_urlsafe(48)
    sess = UserSession(
        user_id=user.id,
        token_hash=_hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.session.add(sess)
    db.session.commit()

    resp = make_response(jsonify({"token": raw_token, "user": _serialize_user(user)}))
    return _issue_session_cookie(resp, raw_token)


@auth_bp.route("/logout", methods=["POST"])
def logout():
    raw_token = _extract_token()
    if raw_token:
        UserSession.query.filter_by(token_hash=_hash_token(raw_token)).delete()
        db.session.commit()
    resp = make_response(jsonify({"message": "Logged out successfully."}))
    resp.delete_cookie("sw_token")
    return resp


@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    return jsonify({"user": _serialize_user(g.current_user)})


@auth_bp.route("/profile", methods=["PUT"])
@login_required
def update_profile():
    data = request.get_json(silent=True) or {}
    user = g.current_user
    profile = user.profile
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.session.add(profile)

    if "full_name" in data:
        profile.full_name = str(data["full_name"]).strip()[:120]
    if "phone" in data:
        profile.phone = re.sub(r"[^0-9+\-\s()]", "", str(data["phone"]))[:30]
    if "bio" in data:
        profile.bio = str(data["bio"]).strip()[:1500]
    if "experience_level" in data and data["experience_level"] in ("Beginner", "Intermediate", "Experienced"):
        profile.experience_level = data["experience_level"]
    if "risk_profile" in data and data["risk_profile"] in ("Conservative", "Moderate", "Aggressive"):
        profile.risk_profile = data["risk_profile"]
    if "investment_goal" in data:
        profile.investment_goal = str(data["investment_goal"]).strip()[:120]
    if "preferred_exchange" in data and data["preferred_exchange"] in ("NSE", "BSE"):
        profile.preferred_exchange = data["preferred_exchange"]

    db.session.commit()
    return jsonify({"user": _serialize_user(user), "message": "Profile updated."})


@auth_bp.route("/preferences", methods=["PUT"])
@login_required
def update_preferences():
    data = request.get_json(silent=True) or {}
    user = g.current_user
    prefs = user.preferences
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.session.add(prefs)

    if "theme" in data and data["theme"] in ("dark", "light"):
        prefs.theme = data["theme"]
    if "default_chart_type" in data and data["default_chart_type"] in ("candlestick", "line", "area"):
        prefs.default_chart_type = data["default_chart_type"]
    if "default_timeframe" in data and data["default_timeframe"] in ("1D", "5D", "1M", "6M", "1Y", "5Y", "MAX"):
        prefs.default_timeframe = data["default_timeframe"]
    if "default_exchange" in data and data["default_exchange"] in ("NSE", "BSE"):
        prefs.default_exchange = data["default_exchange"]
    if "polling_interval_sec" in data:
        try:
            prefs.polling_interval_sec = max(30, min(600, int(data["polling_interval_sec"])))
        except (TypeError, ValueError):
            pass
    if "show_educational_tips" in data:
        prefs.show_educational_tips = bool(data["show_educational_tips"])

    db.session.commit()
    return jsonify({"user": _serialize_user(user), "message": "Preferences saved."})


@auth_bp.route("/password", methods=["PUT"])
@login_required
def change_password():
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not check_password_hash(g.current_user.password_hash, current_pw):
        return jsonify({"error": "Current password is incorrect."}), 400
    if len(new_pw) < 6 or len(new_pw) > 128:
        return jsonify({"error": "New password must be between 6 and 128 characters."}), 400
    g.current_user.password_hash = generate_password_hash(new_pw)
    # Invalidate other existing sessions for security when password changes
    raw_token = _extract_token()
    current_hash = _hash_token(raw_token) if raw_token else ""
    UserSession.query.filter(UserSession.user_id == g.current_user.id, UserSession.token_hash != current_hash).delete()
    db.session.commit()
    return jsonify({"message": "Password changed successfully."})


@auth_bp.route("/notifications", methods=["GET"])
@login_required
def get_notifications():
    items = (
        Notification.query.filter_by(user_id=g.current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    return jsonify({
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "is_read": n.is_read,
                "link": n.link,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in items
        ],
        "unread_count": sum(1 for n in items if not n.is_read),
    })


@auth_bp.route("/notifications/read", methods=["POST"])
@login_required
def mark_notifications_read():
    data = request.get_json(silent=True) or {}
    notif_id = data.get("id")
    if notif_id:
        n = Notification.query.filter_by(id=notif_id, user_id=g.current_user.id).first()
        if n:
            n.is_read = True
    else:
        Notification.query.filter_by(user_id=g.current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return jsonify({"message": "Notifications marked as read."})
