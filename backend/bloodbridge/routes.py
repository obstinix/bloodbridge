import re
import secrets
from datetime import date, timedelta

from flask import Blueprint, abort, current_app, g, jsonify, request
from sqlalchemy import func, text, update
from sqlalchemy.exc import IntegrityError

from werkzeug.exceptions import Unauthorized

from .auth import check_login, end_session, hash_password, signed_in, start_session
from .models import Centre, Donation, Offer, Reminder, Request, Session, Stock, StockChange, User, db, now
from .rules import CITIES, FIRST_TIME_MAX_AGE, GROUPS, INTERVAL_DAYS, MAX_AGE, MIN_AGE, RARE_TYPES, SLOTS, age_on, can_give, distance_km, donors_for, next_donation

api = Blueprint("api", __name__, url_prefix="/api")
URGENCY = ("critical", "urgent", "routine")
BOOK_AHEAD_DAYS = 60
DONATION = "Donation received"


@api.before_request
def need_database():
    if not current_app.config["DATABASE_READY"]:
        abort(503, "This server has no database yet.")
    from .demo import refresh  # demo.py uses this file, so it cannot be imported at the top
    refresh(current_app)


# --- reading input ---------------------------------------------------------

class Form:
    """Collects every problem in a JSON body, so a person sees them all at once."""

    def __init__(self):
        self.data = request.get_json(silent=True)
        if not isinstance(self.data, dict):
            abort(400, "Send a JSON object.")
        self.errors = {}

    def text(self, key, label, longest=100, shortest=1):
        value = self.data.get(key)
        value = " ".join(value.split()) if isinstance(value, str) else ""
        if not shortest <= len(value) <= longest:
            self.errors[key] = f"Enter {label}." if not value else f"Use {shortest} to {longest} characters."
        return value

    def choice(self, key, options, label):
        value = self.data.get(key)
        if not isinstance(value, str) or value not in options:
            self.errors[key] = f"Choose {label}."
        return value

    def note(self, key, longest):
        """Optional text."""
        return self.text(key, "some text", longest) if self.data.get(key) else None

    def yes_no(self, key):
        if type(self.data[key]) is not bool:
            self.errors[key] = "Must be true or false."
        return self.data[key] is True

    def centre(self):
        value = self.data.get("centre_id")
        if value is not None and (type(value) is not int or not db.session.get(Centre, value)):
            self.errors["centre_id"] = "Choose a donation centre."
        return value

    def day(self, key, label, first=None, last=None, message=None):
        try:
            value = date.fromisoformat(self.data.get(key) or "")
        except (TypeError, ValueError):
            self.errors[key] = f"Enter {label}."
            return None
        if (first and value < first) or (last and value > last):
            self.errors[key] = message
        return value

    def whole(self, key, label, low, high):
        value = self.data.get(key)
        if type(value) is not int or not low <= value <= high:
            self.errors[key] = f"{label} must be a whole number from {low} to {high}."
        return value

    def email(self):
        value = self.data.get("email")
        value = value.strip().lower() if isinstance(value, str) else ""
        if len(value) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            self.errors["email"] = "Enter an email address, such as name@example.com."
        return value

    def phone(self):
        value = self.data.get("phone")
        value = re.sub(r"[\s-]", "", value) if isinstance(value, str) else ""
        if not re.fullmatch(r"(\+91|0)?[6-9]\d{9}", value):
            self.errors["phone"] = "Enter a 10-digit Indian mobile number."
        return "+91" + value[-10:]

    def password(self):
        value = self.data.get("password")
        if not isinstance(value, str) or len(value) < 10 or len(value.encode()) > 72:
            self.errors["password"] = "Use 10 to 72 characters."
        return value

    def done(self):
        if self.errors:
            response = jsonify(error="Please check the marked fields.", fields=self.errors)
            response.status_code = 422
            abort(response)


# --- what people may see ---------------------------------------------------

def last_donation(donor):
    return db.session.query(func.max(Donation.on)).filter_by(donor_id=donor.id, status="completed").scalar()


def me(user):
    out = {"role": user.role, "name": user.name, "email": user.email, "phone": user.phone, "city": user.city, "demo": user.demo}
    if user.role == "donor":
        last = last_donation(user)
        due = next_donation(user.sex, last)
        out.update(blood_group=user.blood_group, sex=user.sex, birth_date=user.birth_date.isoformat(), available=user.available,
                   last_donation=last and last.isoformat(), eligible_from=due.isoformat() if due and due > date.today() else None,
                   donations=Donation.query.filter_by(donor_id=user.id, status="completed").count(), max_km=user.max_km, centre_id=user.centre_id,
                   rare_type=user.rare_type, rare_confirmed=user.rare_confirmed, public_label=user.public_label)
    out["show_banner"] = user.show_banner
    if user.role != "admin":
        out["verified"] = user.verified
    return out


def request_out(r):
    return {"id": r.id, "blood_group": r.blood_group, "units": r.units, "urgency": r.urgency, "needed_by": r.needed_by.isoformat(),
            "status": r.status, "created_at": r.created_at.isoformat() + "Z", "hospital": r.hospital.name, "city": r.hospital.city}


def donation_out(d):
    return {"id": d.id, "date": d.on.isoformat(), "status": d.status, "slot": d.slot, "centre": d.centre and {"name": d.centre.name, "city": d.centre.city}}


def by_urgency(rows):
    return sorted(rows, key=lambda r: (r.status != "open", URGENCY.index(r.urgency) if r.status == "open" else 0, r.needed_by, r.id))


def eligible(donor, on, last=...):
    due = next_donation(donor.sex, last_donation(donor) if last is ... else last)
    return donor.available and MIN_AGE <= age_on(donor.birth_date, on) <= MAX_AGE and (not due or due <= on)


def ready_donors():
    """Everyone who could give today, found with two queries however many donors there are."""
    last = dict(db.session.query(Donation.donor_id, func.max(Donation.on)).filter_by(status="completed").group_by(Donation.donor_id).all())
    return [d for d in User.query.filter_by(role="donor", available=True) if eligible(d, date.today(), last.get(d.id))]


def within_reach(donor, city):
    return donor.max_km is None or distance_km(donor.city, city) <= donor.max_km


def by_distance(donors, patient, city):
    """How many of these donors suit a patient, by city, nearest first. Never who they are."""
    found = {}
    for d in donors:
        if can_give(d.blood_group, patient) and within_reach(d, city):
            found[d.city] = found.get(d.city, 0) + 1
    rows = [{"city": c, "donors": n, "distance_km": distance_km(c, city)} for c, n in found.items()]
    return sorted(rows, key=lambda x: (x["distance_km"], x["city"]))


# --- public ----------------------------------------------------------------

@api.get("/health")
def health():
    db.session.execute(text("SELECT 1"))
    return jsonify(status="ok", demo=current_app.config["DEMO"])


@api.get("/summary")
def summary():
    """Totals only: no names, places or people."""
    stock = {s.blood_group: s.units for s in Stock.query}
    needed = dict(db.session.query(Request.blood_group, func.sum(Request.units)).filter_by(status="open").group_by(Request.blood_group).all())
    return jsonify(
        groups=[{"blood_group": b, "units": stock.get(b, 0), "requested": int(needed.get(b, 0)), "can_give_to": [p for p in GROUPS if can_give(b, p)],
                 "can_receive_from": [d for d in GROUPS if can_give(d, b)]} for b in GROUPS],
        open_requests=Request.query.filter_by(status="open").count(),
        cities=sorted(CITIES), rules={"min_age": MIN_AGE, "max_age": MAX_AGE, "first_time_max_age": FIRST_TIME_MAX_AGE, "interval_days": INTERVAL_DAYS}, demo=current_app.config["DEMO"])


# --- accounts --------------------------------------------------------------

@api.post("/register")
def register():
    f = Form()
    role = f.choice("role", ("donor", "hospital"), "donor or hospital")
    user = User(role=role, name=f.text("name", "a name", 100, 2), email=f.email(), phone=f.phone(), city=f.choice("city", CITIES, "a city"))
    password = f.password()
    if role == "donor":
        user.blood_group = f.choice("blood_group", GROUPS, "your blood group")
        user.sex = f.choice("sex", INTERVAL_DAYS, "male or female, which sets the time between donations")
        user.birth_date = f.day("birth_date", "your date of birth")
        if user.birth_date and not MIN_AGE <= age_on(user.birth_date, date.today()) <= MAX_AGE:
            f.errors["birth_date"] = f"Donors must be {MIN_AGE} to {MAX_AGE} years old."
        if f.data.get("consent") is not True:
            f.errors["consent"] = "Please confirm, or we cannot keep your details."
    f.done()
    user.password_hash = hash_password(password)
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="Please check the marked fields.", fields={"email": "This email already has an account."}), 409
    return jsonify(token=start_session(user), user=me(user)), 201


@api.post("/login")
def login():
    data = request.get_json(silent=True)
    data = data if isinstance(data, dict) else {}
    email, password = data.get("email"), data.get("password")
    if not isinstance(email, str) or not isinstance(password, str) or not email or not password:
        abort(400, "Enter your email and password.")
    user = check_login(email.strip().lower()[:254], password)
    return jsonify(token=start_session(user), user=me(user))


@api.post("/demo-login")
def demo_login():
    if not current_app.config["DEMO"]:
        abort(404)
    data = request.get_json(silent=True)
    role = data.get("role") if isinstance(data, dict) else None
    user = User.query.filter_by(role=role, demo=True).order_by(User.id).first() if isinstance(role, str) else None
    if not user:
        abort(404, "There is no such demo account.")
    return jsonify(token=start_session(user), user=me(user))


@api.post("/logout")
def logout():
    end_session()
    return "", 204


@api.get("/me")
@signed_in()
def get_me():
    return jsonify(me(g.user))


@api.patch("/me")
@signed_in()
def change_me():
    f, donor = Form(), g.user.role == "donor"
    if "available" in f.data and donor:
        g.user.available = f.yes_no("available")
    if "show_banner" in f.data:
        g.user.show_banner = f.yes_no("show_banner")
    if "name" in f.data and f.data["name"] != g.user.name:
        if g.user.role == "hospital" and g.user.verified:
            f.errors["name"] = "Staff confirmed this hospital under its current name. Ask an administrator to change it."
        else:
            g.user.name = f.text("name", "a name", 100, 2)
    if "blood_group" in f.data and donor and f.data["blood_group"] != g.user.blood_group:
        # After a donation the group is a laboratory result, and it decides who may receive the blood.
        if g.user.verified:
            f.errors["blood_group"] = "Staff recorded this group when you gave blood, so it cannot be changed here."
        else:
            g.user.blood_group = f.choice("blood_group", GROUPS, "your blood group")
    if "max_km" in f.data and donor:
        g.user.max_km = f.data["max_km"] and f.whole("max_km", "Distance", 25, 3000)
    if "centre_id" in f.data and donor:
        g.user.centre_id = f.centre()
    if "rare_type" in f.data and donor and f.data["rare_type"] != g.user.rare_type:
        g.user.rare_type = f.data["rare_type"] and f.choice("rare_type", RARE_TYPES, "a rare type")
        g.user.rare_confirmed = False
    if "leaderboard" in f.data and donor and f.yes_no("leaderboard") != bool(g.user.public_label):
        g.user.public_label = None if g.user.public_label else new_label()
    if "phone" in f.data:
        g.user.phone = f.phone()
    if "city" in f.data:
        g.user.city = f.choice("city", CITIES, "a city")
    f.done()
    db.session.commit()
    return jsonify(me(g.user))


def new_label():
    """A made-up name for the leaderboard, with no letters that look alike."""
    return "Donor " + "".join(secrets.choice("ACDEFGHJKMNPQRTUVWXY34679") for _ in range(5))


@api.post("/me/password")
@signed_in()
def change_password():
    f = Form()
    if g.user.demo:
        abort(403, "The shared demo account keeps its sign-in.")
    f.data["password"] = f.data.get("new_password")
    new, current = f.password(), f.data.get("current_password")
    if "password" in f.errors:
        f.errors["new_password"] = f.errors.pop("password")
    f.done()
    try:
        check_login(g.user.email, current if isinstance(current, str) else "")  # the same limit on guesses as signing in
    except Unauthorized:
        f.errors["current_password"] = "This is not your current password."
    f.done()
    g.user.password_hash = hash_password(new)
    Session.query.filter_by(user_id=g.user.id).delete()  # signs out every device
    return jsonify(token=start_session(g.user))


@api.get("/me/export")
@signed_in()
def export_me():
    """Everything kept about this person, for them to download."""
    out = {"account": {**me(g.user), "registered": g.user.created_at.isoformat() + "Z"}}
    if g.user.role == "donor":
        out["donations"] = [donation_out(d) for d in Donation.query.filter_by(donor_id=g.user.id).order_by(Donation.on)]
        out["offers"] = [{"at": o.created_at.isoformat() + "Z", **request_out(db.session.get(Request, o.request_id))} for o in Offer.query.filter_by(donor_id=g.user.id).order_by(Offer.id)]
    if g.user.role == "hospital":
        out["requests"] = [{**request_out(r), "contact": r.contact, "notes": r.notes} for r in Request.query.filter_by(hospital_id=g.user.id).order_by(Request.id)]
    return jsonify(out)


@api.delete("/me")
@signed_in("donor", "hospital")
def delete_me():
    """Removes the person and everything about them. Stock totals stay."""
    if g.user.demo:
        abort(403, "The shared demo account cannot be deleted.")
    ids = db.session.query(Request.id).filter_by(hospital_id=g.user.id)
    StockChange.query.filter(StockChange.request_id.in_(ids)).update({"request_id": None}, synchronize_session=False)
    Offer.query.filter((Offer.donor_id == g.user.id) | Offer.request_id.in_(ids)).delete(synchronize_session=False)
    for model, column in ((Donation, Donation.donor_id), (Request, Request.hospital_id), (Session, Session.user_id)):
        model.query.filter(column == g.user.id).delete(synchronize_session=False)
    db.session.delete(g.user)
    db.session.commit()
    return "", 204


# --- donors ----------------------------------------------------------------

@api.get("/donations")
@signed_in("donor")
def my_donations():
    return jsonify([donation_out(d) for d in Donation.query.filter_by(donor_id=g.user.id).order_by(Donation.on.desc(), Donation.id.desc())])


@api.post("/donations")
@signed_in("donor")
def book_donation():
    f = Form()
    today = date.today()
    first = max(today, next_donation(g.user.sex, last_donation(g.user)) or today)
    last = max(first, today) + timedelta(days=BOOK_AHEAD_DAYS)
    on = f.day("date", "a date", first, last, f"Choose a date from {first:%d %b %Y} to {last:%d %b %Y}.")
    centre, slot = f.centre(), f.data.get("slot")
    if slot is not None:
        f.choice("slot", SLOTS, "a time")
    f.done()
    if not MIN_AGE <= age_on(g.user.birth_date, on) <= MAX_AGE:
        abort(409, f"Donors must be {MIN_AGE} to {MAX_AGE} years old on the day.")
    # Lock the donor's row, so two quick clicks cannot both book.
    db.session.execute(db.select(User.id).filter_by(id=g.user.id).with_for_update())
    if Donation.query.filter_by(donor_id=g.user.id, status="scheduled").first():
        abort(409, "You already have a donation booked. Cancel it first to change the date.")
    donation = Donation(donor_id=g.user.id, on=on, centre_id=centre, slot=slot)
    db.session.add(donation)
    db.session.commit()
    return jsonify(donation_out(donation)), 201


@api.post("/donations/<int:donation_id>/cancel")
@signed_in("donor", "admin")
def cancel_donation(donation_id):
    """A donor changes their mind, or an administrator records that nobody came."""
    mine = () if g.user.role == "admin" else (Donation.donor_id == g.user.id,)
    if not move(Donation, donation_id, "scheduled", "cancelled", *mine):
        abort(404, "There is no booked donation to cancel.")
    db.session.commit()
    return "", 204


@api.get("/me/card")
@signed_in("donor")
def my_card():
    return jsonify(code=g.user.card_code, name=g.user.name, blood_group=g.user.blood_group, since=g.user.created_at.date().isoformat(), confirmed_by_staff=g.user.verified,
                   donations=Donation.query.filter_by(donor_id=g.user.id, status="completed").count())


@api.get("/opportunities")
@signed_in("donor")
def opportunities():
    """Open requests this donor's group can help, most urgent first."""
    offered = {o.request_id for o in Offer.query.filter_by(donor_id=g.user.id)}
    rows = [r for r in Request.query.filter_by(status="open") if can_give(g.user.blood_group, r.blood_group) and within_reach(g.user, r.hospital.city)]
    return jsonify([{**request_out(r), "distance_km": distance_km(g.user.city, r.hospital.city), "offered": r.id in offered} for r in by_urgency(rows)])


@api.post("/requests/<int:request_id>/offer")
@signed_in("donor")
def offer(request_id):
    r = db.session.get(Request, request_id)
    if not r or r.status != "open":
        abort(404, "This request is no longer open.")
    if not can_give(g.user.blood_group, r.blood_group):
        abort(409, f"{g.user.blood_group} red cells are not suitable for {r.blood_group} patients.")
    if not eligible(g.user, date.today()):
        abort(409, "You cannot donate yet. Your dashboard shows the date from which you can.")
    db.session.add(Offer(request_id=r.id, donor_id=g.user.id))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()  # offering twice is harmless
    return "", 204


@api.delete("/requests/<int:request_id>/offer")
@signed_in("donor")
def withdraw(request_id):
    Offer.query.filter_by(request_id=request_id, donor_id=g.user.id).delete()
    db.session.commit()
    return "", 204


# --- hospitals and administrators ------------------------------------------

@api.get("/requests")
@signed_in("hospital", "admin")
def requests():
    query = Request.query if g.user.role == "admin" else Request.query.filter_by(hospital_id=g.user.id)
    offers = {}
    for o in Offer.query.filter(Offer.request_id.in_(query.with_entities(Request.id))).order_by(Offer.id):
        offers.setdefault(o.request_id, []).append({"name": o.donor.name, "phone": o.donor.phone, "blood_group": o.donor.blood_group, "city": o.donor.city})
    stock = {s.blood_group: s.units for s in Stock.query}
    ready = ready_donors()
    return jsonify([{**request_out(r), "closed_at": r.closed_at and r.closed_at.isoformat() + "Z", "contact": r.contact, "notes": r.notes, "offers": offers.get(r.id, []),
                     "donors_ready": sum(m["donors"] for m in by_distance(ready, r.blood_group, r.hospital.city)) if r.status == "open" else None,
                     "stock": [{"blood_group": b, "units": stock.get(b, 0)} for b in donors_for(r.blood_group)]} for r in by_urgency(query)])


@api.post("/requests")
@signed_in("hospital")
def create_request():
    if not g.user.verified:
        abort(403, "An administrator has to confirm your hospital before you can ask for blood.")
    f, today = Form(), date.today()
    r = Request(hospital_id=g.user.id, blood_group=f.choice("blood_group", GROUPS, "the patient's blood group"), units=f.whole("units", "Units", 1, 20),
                urgency=f.choice("urgency", URGENCY, "how urgent it is"),
                needed_by=f.day("needed_by", "a date", today, today + timedelta(days=30), "Choose a date within the next 30 days."),
                contact=f.note("contact", 100), notes=f.note("notes", 300))
    f.done()
    db.session.add(r)
    db.session.commit()
    return jsonify(request_out(r)), 201


@api.post("/requests/<int:request_id>/cancel")
@signed_in("hospital")
def cancel_request(request_id):
    if not move(Request, request_id, "open", "cancelled", Request.hospital_id == g.user.id):
        abort(404, "This request is not open.")
    db.session.commit()
    return "", 204


@api.get("/requests/<int:request_id>/matches")
@signed_in("hospital", "admin")
def matches(request_id):
    """How many donors could help, by distance. Contact details need the donor's own offer."""
    r = db.session.get(Request, request_id)
    if not r or (g.user.role == "hospital" and r.hospital_id != g.user.id):
        abort(404, "There is no such request.")
    return jsonify(by_distance(ready_donors(), r.blood_group, r.hospital.city))


@api.get("/matches")
@signed_in("hospital")
def possible_matches():
    """The same count before a request is sent."""
    group = request.args.get("group", "").replace(" ", "+")
    if group not in GROUPS:
        abort(422, "Choose a blood group.")
    return jsonify(by_distance(ready_donors(), group, g.user.city))


def move(model, row_id, old, new, *where):
    """Change a status only if it is still what we think it is. Safe when two people act at once."""
    values = {"status": new}
    if model is Request:
        values["closed_at"] = now()
    return db.session.execute(update(model).where(model.id == row_id, model.status == old, *where).values(**values)).rowcount == 1


def change_stock(group, change, reason, request_id=None):
    if not db.session.get(Stock, group):
        db.session.add(Stock(blood_group=group, units=0))
        db.session.flush()
    done = db.session.execute(update(Stock).where(Stock.blood_group == group, Stock.units + change >= 0).values(units=Stock.units + change))
    if done.rowcount != 1:
        db.session.rollback()
        abort(409, f"There is not enough {group} in stock. Nothing was changed.")
    db.session.add(StockChange(blood_group=group, change=change, reason=reason, request_id=request_id))


@api.post("/requests/<int:request_id>/fulfil")
@signed_in("admin")
def fulfil(request_id):
    """Issue units: {"use": {"O-": 1, "A-": 2}}. All of it happens, or none of it."""
    use = Form().data.get("use")
    r = db.session.get(Request, request_id)
    if not r:
        abort(404, "There is no such request.")
    if not isinstance(use, dict) or any(b not in GROUPS or type(n) is not int or n < 0 for b, n in use.items()):
        abort(422, "Say how many units of each blood group to issue.")
    use = {b: n for b, n in use.items() if n}
    wrong = [b for b in use if not can_give(b, r.blood_group)]
    if wrong:
        abort(422, f"{wrong[0]} red cells are not suitable for {r.blood_group} patients.")
    if sum(use.values()) != r.units:
        abort(422, f"Choose exactly {r.units} units.")
    if not move(Request, r.id, "open", "fulfilled"):
        abort(409, "This request is no longer open.")
    for b in sorted(use):
        change_stock(b, -use[b], f"Issued to {r.hospital.name}"[:120], r.id)
    db.session.commit()
    return jsonify(request_out(r))


@api.get("/admin")
@signed_in("admin")
def overview():
    since = date.today() - timedelta(days=56)
    issued = dict(db.session.query(StockChange.blood_group, -func.sum(StockChange.change)).filter(StockChange.change < 0, StockChange.request_id.isnot(None), StockChange.at >= since)
                  .group_by(StockChange.blood_group).all())
    booked = Donation.query.filter_by(status="scheduled").order_by(Donation.on)
    return jsonify(
        hospitals=[{"id": h.id, "name": h.name, "email": h.email, "phone": h.phone, "city": h.city, "verified": h.verified} for h in User.query.filter_by(role="hospital").order_by(User.verified, User.name)],
        donations=[{**donation_out(d), "name": d.donor.name, "phone": d.donor.phone, "blood_group": d.donor.blood_group, "city": d.donor.city} for d in booked],
        stock=[{"blood_group": s.blood_group, "units": s.units, "issued_per_week": round(int(issued.get(s.blood_group, 0)) / 8, 1)} for s in sorted(Stock.query, key=lambda s: GROUPS.index(s.blood_group))],
        changes=[{"at": c.at.isoformat() + "Z", "blood_group": c.blood_group, "change": c.change, "reason": c.reason} for c in StockChange.query.order_by(StockChange.id.desc()).limit(25)],
        donors=User.query.filter_by(role="donor").count())


@api.post("/hospitals/<int:hospital_id>/verify")
@signed_in("admin")
def verify(hospital_id):
    h = User.query.filter_by(id=hospital_id, role="hospital").first()
    if not h:
        abort(404, "There is no such hospital.")
    h.verified = True
    db.session.commit()
    return "", 204


@api.post("/donations/<int:donation_id>/complete")
@signed_in("admin")
def complete(donation_id):
    d = db.session.get(Donation, donation_id)
    if not d:
        abort(404, "There is no such donation.")
    if d.on > date.today():
        abort(409, "This donation is booked for a later day.")
    if not move(Donation, d.id, "scheduled", "completed"):
        abort(409, "This donation was already recorded or cancelled.")
    d.donor.verified = True  # staff met this person and tested the blood
    change_stock(d.donor.blood_group, 1, DONATION)
    db.session.commit()
    return "", 204


@api.post("/stock")
@signed_in("admin")
def adjust():
    f = Form()
    group = f.choice("blood_group", GROUPS, "a blood group")
    change = f.whole("change", "Change", -100, 100)
    reason = f.text("reason", "a reason", 100, 3)
    if change == 0:
        f.errors["change"] = "Enter a number other than 0."
    f.done()
    change_stock(group, change, reason)
    db.session.commit()
    return "", 204


@api.post("/stock/target")
@signed_in("admin")
def set_target():
    """The level a group should be at, which decides when it counts as low."""
    f = Form()
    group, target = f.choice("blood_group", GROUPS, "a blood group"), f.whole("target", "Target", 1, 1000)
    f.done()
    row = db.session.get(Stock, group)
    if not row:
        row = Stock(blood_group=group, units=0)
        db.session.add(row)
    row.target = target
    db.session.commit()
    return "", 204
