import secrets
from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import CheckConstraint, UniqueConstraint

from .rules import DEFAULT_TARGETS

db = SQLAlchemy()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_card_code():
    return secrets.token_urlsafe(16)


class User(db.Model):
    """An account. Donor and hospital columns are empty for other roles."""
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    role = db.Column(db.String(10), nullable=False)
    email = db.Column(db.String(254), unique=True, nullable=False)
    password_hash = db.Column(db.String(60), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(16))
    city = db.Column(db.String(40))
    created_at = db.Column(db.DateTime, nullable=False, default=now)
    # Donors
    blood_group = db.Column(db.String(3))
    sex = db.Column(db.String(6))
    birth_date = db.Column(db.Date)
    available = db.Column(db.Boolean, nullable=False, default=True)
    max_km = db.Column(db.Integer)  # how far this donor will travel; empty means any distance
    centre_id = db.Column(db.ForeignKey("centres.id", ondelete="SET NULL"))
    # A phenotype outside ABO and RhD. Self-declared until staff confirm it with a test.
    rare_type = db.Column(db.String(10))
    rare_confirmed = db.Column(db.Boolean, nullable=False, default=False)
    # Shown on the public leaderboard instead of a name. Empty means not taking part.
    public_label = db.Column(db.String(20), unique=True)
    show_banner = db.Column(db.Boolean, nullable=False, default=True)
    # In the donor card's QR code. Random, so it says nothing about the person and cannot be guessed.
    card_code = db.Column(db.String(32), unique=True, nullable=False, default=new_card_code)
    # Staff have confirmed a hospital, which lets it ask for blood, or have met a donor and recorded a donation
    verified = db.Column(db.Boolean, nullable=False, default=False)
    demo = db.Column(db.Boolean, nullable=False, default=False)
    __table_args__ = (CheckConstraint("role IN ('donor', 'hospital', 'admin')"),)


class Session(db.Model):
    """A sign-in. Only a hash of the token is stored."""
    __tablename__ = "sessions"
    token_hash = db.Column(db.String(64), primary_key=True)
    user_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False)


class FailedLogin(db.Model):
    __tablename__ = "failed_logins"
    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(64), nullable=False, index=True)
    at = db.Column(db.DateTime, nullable=False, default=now)


class Centre(db.Model):
    """A place to give blood."""
    __tablename__ = "centres"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    city = db.Column(db.String(40), nullable=False)


class Donation(db.Model):
    __tablename__ = "donations"
    id = db.Column(db.Integer, primary_key=True)
    donor_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    on = db.Column("donation_date", db.Date, nullable=False)
    status = db.Column(db.String(10), nullable=False, default="scheduled")
    centre_id = db.Column(db.ForeignKey("centres.id", ondelete="SET NULL"))
    slot = db.Column(db.String(5))
    donor = db.relationship(User)
    centre = db.relationship(Centre)
    __table_args__ = (CheckConstraint("status IN ('scheduled', 'completed', 'cancelled')"),)


class Request(db.Model):
    __tablename__ = "requests"
    id = db.Column(db.Integer, primary_key=True)
    hospital_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    blood_group = db.Column(db.String(3), nullable=False)
    units = db.Column(db.Integer, nullable=False)
    urgency = db.Column(db.String(8), nullable=False)
    needed_by = db.Column(db.Date, nullable=False)
    # For the blood bank only. Never shown to donors or on public pages.
    contact = db.Column(db.String(100))
    notes = db.Column(db.String(300))
    status = db.Column(db.String(10), nullable=False, default="open", index=True)
    created_at = db.Column(db.DateTime, nullable=False, default=now)
    closed_at = db.Column(db.DateTime)
    hospital = db.relationship(User)
    __table_args__ = (
        CheckConstraint("units BETWEEN 1 AND 20"),
        CheckConstraint("urgency IN ('critical', 'urgent', 'routine')"),
        CheckConstraint("status IN ('open', 'fulfilled', 'cancelled')"),
    )


class Offer(db.Model):
    """A donor's agreement to be contacted about one request."""
    __tablename__ = "offers"
    id = db.Column(db.Integer, primary_key=True)
    request_id = db.Column(db.ForeignKey("requests.id", ondelete="CASCADE"), nullable=False)
    donor_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=now)
    donor = db.relationship(User)
    __table_args__ = (UniqueConstraint("request_id", "donor_id"),)


class Reminder(db.Model):
    """A note administrators leave each other about one blood group."""
    __tablename__ = "reminders"
    id = db.Column(db.Integer, primary_key=True)
    blood_group = db.Column(db.String(3), nullable=False)
    note = db.Column(db.String(200), nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=now)


class DemoDay(db.Model):
    """One row: the day the demonstration was last filled."""
    __tablename__ = "demo_day"
    id = db.Column(db.Integer, primary_key=True)
    day = db.Column(db.Date, nullable=False)


class Stock(db.Model):
    __tablename__ = "stock"
    blood_group = db.Column(db.String(3), primary_key=True)
    units = db.Column(db.Integer, nullable=False, default=0)
    # The level the bank wants to hold. "Low" and "critical" are measured against it.
    target = db.Column(db.Integer, nullable=False, default=lambda c: DEFAULT_TARGETS[c.get_current_parameters()["blood_group"]])
    __table_args__ = (CheckConstraint("units >= 0"), CheckConstraint("target > 0"))


class StockChange(db.Model):
    """Every movement of stock. The sum per group always equals Stock.units."""
    __tablename__ = "stock_changes"
    id = db.Column(db.Integer, primary_key=True)
    blood_group = db.Column(db.String(3), nullable=False)
    change = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(120), nullable=False)
    request_id = db.Column(db.ForeignKey("requests.id", ondelete="SET NULL"))
    at = db.Column(db.DateTime, nullable=False, default=now)
