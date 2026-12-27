"""Creates the tables and, when DEMO=1, fills an empty database with invented people."""
import random
import secrets
from datetime import date, timedelta

from sqlalchemy.exc import IntegrityError

from .auth import hash_password
from .commands import admin_from_environment
from .models import Centre, Donation, Offer, Reminder, Request, Stock, StockChange, User, db, now
from .routes import new_label
from .rules import CITIES, GROUPS, SLOTS, can_give

FIRST = "Aarav Diya Kabir Meera Rohan Ananya Vivaan Isha Arjun Tara Nikhil Sana Dev Leela Omar Priya".split()
RECORD_DAYS = 182  # how far back the stock record goes
LAST = "Sharma Iyer Khan Patel Das Nair Singh Joshi Rao Fernandes".split()


def prepare(app):
    db.create_all()
    admin_from_environment()
    if app.config["DEMO"] and not User.query.filter_by(demo=True).first():
        try:
            seed(date.today())
        except IntegrityError:  # another instance got there first
            db.session.rollback()


def seed(today):
    pick = random.Random(7)
    unusable = hash_password(secrets.token_urlsafe(24))  # demo accounts open only through /api/demo-login
    phone = lambda: "+9190000" + "".join(str(pick.randrange(10)) for _ in range(5))
    person = lambda **k: User(password_hash=unusable, demo=True, phone=phone(), created_at=now() - timedelta(days=960), **k)
    db.session.add(person(role="admin", name="Demo administrator", email="admin@demo.example"))
    hospitals = [person(role="hospital", name=n, email=f"hospital{i}@demo.example", city=c, verified=i < 4) for i, (n, c) in enumerate([
        ("Lakeside Hospital (demo)", "Pune"), ("Harbour Clinic (demo)", "Mumbai"), ("Hillview Hospital (demo)", "Bengaluru"),
        ("Northgate Hospital (demo)", "Delhi"), ("Riverbank Clinic (demo)", "Pune")])]
    centres = {city: Centre(name=f"{name} (demo)", city=city) for city, name in (
        ("Pune", "Riverside Donor Centre"), ("Mumbai", "Seaview Donor Centre"), ("Bengaluru", "Garden City Donor Centre"), ("Delhi", "Northgate Donor Centre"))}
    donors = []
    # Weights follow the usual order in India: O+ and B+ are common, negatives are rare.
    # The first donor is the shared demo account. O- can answer every request.
    groups = ["O-", "O+"] + pick.choices(GROUPS, [2, 37, 1, 22, 2, 32, 1, 8], k=58)
    cities = ["Pune", "Mumbai"] + pick.choices(list(CITIES), k=58)
    for i, (group, city) in enumerate(zip(groups, cities)):
        donors.append(person(role="donor", name=f"{pick.choice(FIRST)} {pick.choice(LAST)}", email=f"donor{i}@demo.example", city=city, blood_group=group,
                             sex=pick.choice(["male", "female"]), birth_date=today - timedelta(days=pick.randrange(19 * 366, 60 * 365))))
    db.session.add_all(hospitals + donors + list(centres.values()))
    db.session.flush()
    centre_near = lambda donor: centres.get(donor.city) or centres["Pune"]
    slot = lambda: pick.choice(SLOTS)

    # Donations. Those older than the stock record only appear in the donor's own history.
    events, recent = [], set()
    for i, donor in enumerate(donors):
        gave = [520, 390, 265, 134] if i == 0 else ([200] if pick.random() < .5 else []) + ([pick.randrange(5, 55)] if pick.random() < .4 else [])
        if i and 200 in gave:
            gave += [200 + 140 * n for n in range(1, pick.choice([1, 1, 2, 3, 5]))]
        for days in gave:
            donor.verified = True
            db.session.add(Donation(donor_id=donor.id, on=today - timedelta(days=days), status="completed", centre_id=centre_near(donor).id, slot=slot()))
            if days < RECORD_DAYS:
                events.append((days, donor.blood_group, 1, "Donation received", None))
            if days < 60:
                recent.add(donor.id)
        donor.created_at = now() - timedelta(days=max(gave) + 12 if gave else pick.randrange(4, 420), hours=pick.randrange(24))
        if gave and i and pick.random() < .7:
            donor.public_label = new_label()

    # Six months of requests. Blood collected from walk-in donors each week replaces what was issued,
    # except for O-, where collection stopped five weeks ago. That is the shortage the site shows.
    issued = {}
    day = RECORD_DAYS - 3.0
    while day > 3:
        hospital, group = pick.choice(hospitals[:4]), pick.choice(["O+"] * 5 + ["B+"] * 5 + ["A+"] * 3 + ["AB+", "O-", "O-", "A-", "B-"])
        units = pick.randrange(1, 5) if group.endswith("+") else pick.randrange(1, 3)
        took = min(pick.choice([.1, .2, .4, .8, 1.5]), day - 1)
        r = Request(hospital_id=hospital.id, blood_group=group, units=units, urgency=pick.choice(["critical", "urgent", "urgent", "routine", "routine"]),
                    needed_by=today - timedelta(days=int(day) - 2), status="cancelled" if pick.random() < .08 else "fulfilled",
                    created_at=now() - timedelta(days=day), closed_at=now() - timedelta(days=day - took))
        if r.status == "fulfilled":
            events.append((day - took, group, -units, f"Issued to {hospital.name}", r))
            week = int((day - took) // 7)
            issued[week, group] = issued.get((week, group), 0) + units
        db.session.add(r)
        day -= pick.uniform(.8, 3.2)
    for (week, group), units in issued.items():
        if group != "O-" or week >= 5:
            events.append((week * 7 + 7, group, units, "Collected from walk-in donors", None))
    stock = {"O-": 5, "O+": 36, "A-": 8, "A+": 35, "B-": 7, "B+": 36, "AB-": 4, "AB+": 12}
    for group, units in stock.items():
        events.append((RECORD_DAYS, group, units - sum(e[2] for e in events if e[1] == group), "Opening stock", None))
    db.session.flush()
    for days, group, change, reason, r in sorted(events, key=lambda e: -e[0]):
        db.session.add(StockChange(blood_group=group, change=change, reason=reason, at=now() - timedelta(days=days), request_id=r and r.id))

    o_donors = [d for d in donors[1:] if d.blood_group.startswith("O")]
    for donor, confirmed in zip(o_donors, (True, False)):
        donor.rare_type, donor.rare_confirmed = "bombay", confirmed
    open_requests = []
    for hospital, group, units, urgency, days, minutes in ((0, "O-", 3, "critical", 0, 12), (0, "A+", 2, "routine", 6, 1500), (1, "B-", 2, "urgent", 2, 190), (2, "AB-", 6, "urgent", 1, 95), (3, "O+", 4, "routine", 9, 2900)):
        open_requests.append(Request(hospital_id=hospitals[hospital].id, blood_group=group, units=units, urgency=urgency, needed_by=today + timedelta(days=days), contact="Duty transfusion officer", notes="Deliver to the blood storage unit." if urgency != "routine" else None,
                                     created_at=now() - timedelta(minutes=minutes)))
    db.session.add_all(open_requests)
    db.session.flush()
    for donor in [d for d in donors[2:] if d.id not in recent and can_give(d.blood_group, "A+")][:2]:
        db.session.add(Offer(request_id=open_requests[1].id, donor_id=donor.id))
    rested = [d for d in donors[2:] if d.id not in recent]
    for donor, days in zip(rested, (0, 0, 1, 3, 4)):
        db.session.add(Donation(donor_id=donor.id, on=today + timedelta(days=days), centre_id=centre_near(donor).id, slot=slot()))
    db.session.add_all(Stock(blood_group=g, units=n) for g, n in stock.items())
    db.session.add(Reminder(blood_group="O-", note="Call the Pune donors who are ready to give.", created_at=now() - timedelta(hours=20)))
    db.session.commit()
