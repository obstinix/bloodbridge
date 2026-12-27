"""The demonstration starts afresh each day, and people who registered notice nothing."""
import os
import threading
from datetime import date, timedelta

import pytest

from bloodbridge import create_app, demo
from bloodbridge.models import DemoDay, Donation, Offer, Reminder, Request, Stock, StockChange, User, db

from .conftest import PASSWORD, Client, donor_body
from .test_api import ask, day


@pytest.fixture
def shown(tmp_path):
    """An app with the demonstration on, using the same database choice as the other tests."""
    config = {"SQLALCHEMY_DATABASE_URI": os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'shown.db'}", "DATABASE_READY": True}
    empty = create_app({**config, "DEMO": False})
    with empty.app_context():
        db.drop_all()
        db.session.remove()
        db.engine.dispose()
    app = create_app({**config, "DEMO": True})
    with app.app_context():
        yield app
        db.session.remove()
        db.engine.dispose()


def tomorrow(app, monkeypatch, days=1):
    """Makes the reset see a later day. Rows are dated from it, so checks on dates use it too."""
    later = date.today() + timedelta(days=days)
    monkeypatch.setattr(demo, "date", type("Later", (date,), {"today": classmethod(lambda cls: later)}))
    db.session.remove()
    return later


def demo_client(app, role):
    return Client(app, Client(app)("POST", "/demo-login", {"role": role})[1]["token"])


def test_registered_people_keep_everything(shown, monkeypatch):
    anyone, admin = Client(shown), demo_client(shown, "admin")
    donor = Client(shown, anyone("POST", "/register", donor_body())[1]["token"])
    body = {"role": "hospital", "name": "Real Hospital", "email": "real@example.com", "phone": "9876543210", "city": "Mumbai", "password": PASSWORD}
    hospital = Client(shown, anyone("POST", "/register", body)[1]["token"])
    admin("POST", f"/hospitals/{next(h['id'] for h in admin('GET', '/admin')[1]['hospitals'] if h['name'] == 'Real Hospital')}/verify")
    centre = anyone("GET", "/public/centres")[1]["centres"][0]["id"]
    donor("PATCH", "/me", {"leaderboard": True, "centre_id": centre})
    issued, waiting = ask(hospital, blood_group="B+", units=3), ask(hospital, notes="Ward 4")
    assert admin("POST", f"/requests/{issued}/fulfil", {"use": {"B+": 3}})[0] == 200
    donor("POST", f"/requests/{waiting}/offer")
    donor("POST", "/donations", {"date": day(0), "centre_id": centre, "slot": "09:00"})
    admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")
    before = [donor("GET", "/me/export")[1], donor("GET", "/me/card")[1], hospital("GET", "/me/export")[1]]

    tomorrow(shown, monkeypatch)
    assert anyone("GET", "/public/overview")[0] == 200
    assert admin("GET", "/me")[0] == 401  # the demo administrator was replaced, so the reset did happen
    assert [donor("GET", "/me/export")[1], donor("GET", "/me/card")[1], hospital("GET", "/me/export")[1]] == before  # still signed in, nothing changed
    assert hospital("GET", "/requests")[1][0]["offers"][0]["name"] == "Donor 1"
    assert anyone("POST", "/login", {"email": "real@example.com", "password": PASSWORD})[0] == 200
    assert StockChange.query.filter_by(request_id=issued).one().change == -3


def test_everything_invented_starts_afresh(shown, monkeypatch):
    anyone, admin, donor, hospital = Client(shown), *(demo_client(shown, r) for r in ("admin", "donor", "hospital"))
    first, code = anyone("GET", "/public/overview")[1], donor("GET", "/me/card")[1]["code"]
    # Visitors make a mess
    for r in hospital("GET", "/requests")[1]:
        hospital("POST", f"/requests/{r['id']}/cancel")
    admin("POST", "/stock", {"blood_group": "O+", "change": -36, "reason": "Mischief"})
    admin("POST", "/stock/target", {"blood_group": "O-", "target": 1})
    admin("POST", "/admin/reminders", {"blood_group": "A+", "note": "Mischief"})
    donor("PATCH", "/me", {"name": "Rude Name", "city": "Delhi"})
    assert anyone("GET", "/public/overview")[1]["groups"] != first["groups"]

    later = tomorrow(shown, monkeypatch, 30)
    again = anyone("GET", "/public/overview")[1]
    strip = lambda o: ([{k: g[k] for k in ("blood_group", "units", "target", "level", "requested")} for g in o["groups"]], o["totals"], o["hospitals"])
    assert strip(again) == strip(first)
    assert all(r["needed_by"] >= later.isoformat() for r in again["requests"])  # nothing is overdue
    donor = demo_client(shown, "donor")
    assert donor("GET", "/me")[1]["name"] != "Rude Name"
    assert donor("GET", "/me/card")[1]["code"] == code  # a saved card still scans
    assert "Mischief" not in str([r.note for r in Reminder.query]) + str([c.reason for c in StockChange.query])


def test_stock_still_adds_up_after_many_days(shown, monkeypatch):
    anyone = Client(shown)
    hospital = Client(shown, anyone("POST", "/register", {"role": "hospital", "name": "Real Hospital", "email": "real@example.com", "phone": "9876543210", "city": "Pune", "password": PASSWORD})[1]["token"])
    for n in range(4):
        admin = demo_client(shown, "admin")
        if not n:
            admin("POST", f"/hospitals/{next(h['id'] for h in admin('GET', '/admin')[1]['hospitals'] if h['name'] == 'Real Hospital')}/verify")
        assert admin("POST", f"/requests/{ask(hospital, blood_group='AB+', units=12)}/fulfil", {"use": {"AB+": 12}})[0] == 200
        tomorrow(shown, monkeypatch, n + 1)
        anyone("GET", "/public/overview")
        for s in Stock.query:
            level = 0
            for c in StockChange.query.filter_by(blood_group=s.blood_group).order_by(StockChange.at, StockChange.change.desc()):
                level += c.change
                assert level >= 0
            assert level == s.units
    assert len(hospital("GET", "/requests")[1]) == 4
    assert User.query.filter_by(demo=True, role="donor").count() == 60 and User.query.filter_by(demo=True, role="hospital").count() == 5


def test_it_happens_once_a_day_even_when_many_arrive_together(shown, monkeypatch):
    seeds = []
    real_seed = demo.seed
    monkeypatch.setattr(demo, "seed", lambda *a: (seeds.append(1), real_seed(*a)))
    tomorrow(shown, monkeypatch)
    results = []
    # Each has forgotten that today is done, like separate servers
    def visit():
        with shown.app_context():
            shown.config.pop("DEMO_FRESH", None)
            results.append(Client(shown)("GET", "/public/overview")[0])
            db.session.remove()
    visitors = [threading.Thread(target=visit) for _ in range(5)]
    [v.start() for v in visitors], [v.join() for v in visitors]
    assert results == [200] * 5 and len(seeds) == 1
    Client(shown)("GET", "/public/overview")
    assert len(seeds) == 1 and User.query.filter_by(demo=True).count() == 66


def test_a_failed_reset_changes_nothing(shown, monkeypatch):
    from sqlalchemy.exc import OperationalError
    count = lambda: (User.query.count(), Donation.query.count(), Request.query.count(), Offer.query.count(), StockChange.query.count(), DemoDay.query.one().day)
    before = count()

    def broken(*_):
        raise OperationalError("lost", {}, Exception("connection"))
    monkeypatch.setattr(demo, "seed", broken)
    tomorrow(shown, monkeypatch)
    assert Client(shown)("GET", "/public/overview")[0] == 200  # yesterday's demonstration is still shown
    assert count() == before


def test_without_the_demonstration_nothing_is_ever_reset(app, anyone, join, admin, monkeypatch):
    join()
    admin("POST", "/stock", {"blood_group": "O+", "change": 5, "reason": "Real stock"})
    tomorrow(app, monkeypatch, 5)
    assert anyone("GET", "/public/overview")[1]["totals"]["donors"] == 1
    assert Stock.query.one().units == 5 and DemoDay.query.count() == 0
