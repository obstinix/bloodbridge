from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import CheckConstraint, UniqueConstraint

db = SQLAlchemy()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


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
    # Hospitals: an administrator confirms each one before it can ask for blood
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


class Donation(db.Model):
    __tablename__ = "donations"
    id = db.Column(db.Integer, primary_key=True)
    donor_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    on = db.Column("donation_date", db.Date, nullable=False)
    status = db.Column(db.String(10), nullable=False, default="scheduled")
    donor = db.relationship(User)
    __table_args__ = (CheckConstraint("status IN ('scheduled', 'completed', 'cancelled')"),)


class Request(db.Model):
    __tablename__ = "requests"
    id = db.Column(db.Integer, primary_key=True)
    hospital_id = db.Column(db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    blood_group = db.Column(db.String(3), nullable=False)
    units = db.Column(db.Integer, nullable=False)
    urgency = db.Column(db.String(8), nullable=False)
    needed_by = db.Column(db.Date, nullable=False)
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


class Stock(db.Model):
    __tablename__ = "stock"
    blood_group = db.Column(db.String(3), primary_key=True)
    units = db.Column(db.Integer, nullable=False, default=0)
    __table_args__ = (CheckConstraint("units >= 0"),)


class StockChange(db.Model):
    """Every movement of stock. The sum per group always equals Stock.units."""
    __tablename__ = "stock_changes"
    id = db.Column(db.Integer, primary_key=True)
    blood_group = db.Column(db.String(3), nullable=False)
    change = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(120), nullable=False)
    request_id = db.Column(db.ForeignKey("requests.id", ondelete="SET NULL"))
    at = db.Column(db.DateTime, nullable=False, default=now)
