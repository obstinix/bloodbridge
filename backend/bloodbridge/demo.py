"""Creates the tables and, when DEMO=1, fills an empty database with invented people."""
import random
import secrets
from datetime import date, timedelta

from sqlalchemy.exc import IntegrityError

from .auth import hash_password
from .commands import admin_from_environment
from .models import Centre, Donation, Offer, Request, Stock, StockChange, User, db, now
from .rules import CITIES, GROUPS, can_give

FIRST = "Aarav Diya Kabir Meera Rohan Ananya Vivaan Isha Arjun Tara Nikhil Sana Dev Leela Omar Priya".split()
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
    person = lambda **k: User(password_hash=unusable, demo=True, phone=phone(), created_at=now() - timedelta(days=540), **k)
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
    stock = dict.fromkeys(GROUPS, 0)

    def move(group, change, reason, days, request=None):
        stock[group] += change
        db.session.add(StockChange(blood_group=group, change=change, reason=reason, at=now() - timedelta(days=days), request_id=request and request.id))

    for group, units in zip(GROUPS, (9, 42, 8, 30, 7, 38, 4, 14)):
        move(group, units, "Opening stock", 60)
    recent = set()
    centre_near = lambda donor: centres.get(donor.city) or centres["Pune"]
    for i, donor in enumerate(donors):
        for days in ([200] if pick.random() < .5 else []) + ([pick.randrange(5, 55)] if pick.random() < .4 else []) if i else (520, 390, 265, 134):
            donor.verified = True
            db.session.add(Donation(donor_id=donor.id, on=today - timedelta(days=days), status="completed", centre_id=centre_near(donor).id))
            if days < 60:
                recent.add(donor.id)
                move(donor.blood_group, 1, "Donation received", days)
    for days in range(52, 2, -4):
        hospital, group = pick.choice(hospitals[:4]), pick.choice(["O+", "B+", "A+", "O+", "AB+", "O-"])
        units = min(pick.randrange(1, 5), stock[group])
        if units:
            r = Request(hospital_id=hospital.id, blood_group=group, units=units, urgency=pick.choice(["urgent", "routine"]), needed_by=today - timedelta(days=days - 2),
                        status="fulfilled", created_at=now() - timedelta(days=days), closed_at=now() - timedelta(days=days - 1))
            db.session.add(r)
            db.session.flush()
            move(group, -units, f"Issued to {hospital.name}", days - 1, r)
    open_requests = []
    for hospital, group, units, urgency, days, minutes in ((0, "O-", 3, "critical", 0, 12), (0, "A+", 2, "routine", 6, 1500), (1, "B-", 2, "urgent", 2, 190), (2, "AB-", 6, "urgent", 1, 95), (3, "O+", 4, "routine", 9, 2900)):
        open_requests.append(Request(hospital_id=hospitals[hospital].id, blood_group=group, units=units, urgency=urgency, needed_by=today + timedelta(days=days),
                                     created_at=now() - timedelta(minutes=minutes)))
    db.session.add_all(open_requests)
    db.session.flush()
    for donor in [d for d in donors[2:] if d.id not in recent and can_give(d.blood_group, "A+")][:2]:
        db.session.add(Offer(request_id=open_requests[1].id, donor_id=donor.id))
    rested = [d for d in donors[2:] if d.id not in recent]
    for donor, days in zip(rested, (0, 0, 1, 3, 4)):
        db.session.add(Donation(donor_id=donor.id, on=today + timedelta(days=days), centre_id=centre_near(donor).id))
    db.session.add_all(Stock(blood_group=g, units=n) for g, n in stock.items())
    db.session.commit()
