import hashlib
import secrets
from datetime import timedelta
from functools import wraps

import bcrypt
from flask import abort, g, request

from .models import FailedLogin, Session, User, db, now

SESSION_DAYS = 7
MAX_FAILURES, WINDOW = 8, timedelta(minutes=15)
# Compared when the account does not exist, so both cases take the same time.
_DUMMY = bcrypt.hashpw(b"no such account", bcrypt.gensalt())


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def _digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def start_session(user):
    token = secrets.token_urlsafe(32)
    Session.query.filter(Session.expires_at < now()).delete()
    db.session.add(Session(token_hash=_digest(token), user_id=user.id, expires_at=now() + timedelta(days=SESSION_DAYS)))
    db.session.commit()
    return token


def check_login(email, password):
    key = _digest(email)
    FailedLogin.query.filter(FailedLogin.at < now() - WINDOW).delete()
    if FailedLogin.query.filter_by(key=key).count() >= MAX_FAILURES:
        db.session.commit()
        abort(429, "Too many failed attempts for this email. Try again in 15 minutes.")
    user = User.query.filter_by(email=email).first()
    ok = bcrypt.checkpw(password.encode()[:72], user.password_hash.encode() if user else _DUMMY)
    if not (user and ok):
        db.session.add(FailedLogin(key=key))
        db.session.commit()
        abort(401, "The email or password is not right.")
    FailedLogin.query.filter_by(key=key).delete()
    return user


def _bearer():
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    return _digest(token) if scheme == "Bearer" and token else None


def signed_in(*roles):
    def wrap(view):
        @wraps(view)
        def inner(*args, **kwargs):
            digest = _bearer()
            session = db.session.get(Session, digest) if digest else None
            if not session or session.expires_at < now():
                abort(401, "Please sign in.")
            g.user = db.session.get(User, session.user_id)
            if not g.user:
                abort(401, "Please sign in.")
            if roles and g.user.role not in roles:
                abort(403, "Your account cannot do this.")
            return view(*args, **kwargs)
        return inner
    return wrap


def end_session():
    digest = _bearer()
    if digest:
        Session.query.filter_by(token_hash=digest).delete()
        db.session.commit()
