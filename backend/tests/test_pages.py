"""The endpoints behind the restored pages."""
from datetime import date, timedelta

import pytest

from bloodbridge.insight import forecast
from bloodbridge.models import Centre, Donation, Request, StockChange, User, db, now

from .conftest import PASSWORD, Client
from .test_api import ask, day, stock


def give(donor, admin, on=0):
    """Books a visit and records it."""
    assert donor("POST", "/donations", {"date": day(on)})[0] == 201
    assert admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")[0] == 204


# --- public pages

def test_public_pages_name_no_donor(anyone, join, hospital, admin):
    donor = join(name="Hidden Name")
    donor("PATCH", "/me", {"leaderboard": True, "rare_type": "bombay"})
    give(donor, admin)
    donor("POST", f"/requests/{ask(hospital, contact='Private Contact', notes='Private note')}/offer")
    for path in ("/overview", "/requests", "/map", "/leaderboard", "/rare", "/centres"):
        status, body = anyone("GET", "/public" + path)
        assert status == 200
        assert not any(secret in str(body) for secret in ("Hidden", "987654", "@", "Private")), path


def test_overview_hides_small_numbers_of_ready_donors(anyone, join, hospital):
    ask(hospital)
    ready = lambda: anyone("GET", "/public/overview")[1]["requests"][0]["donors_ready"]
    assert ready() == 0
    join(), join()
    assert ready() is None
    join()
    assert ready() == 3


def test_map_has_confirmed_hospitals_at_city_centres(app, anyone, hospital):
    body = {"role": "hospital", "name": "Not confirmed", "email": "n@example.com", "phone": "9876543210", "city": "Delhi", "password": PASSWORD}
    Client(app)("POST", "/register", body)
    ask(hospital)
    assert anyone("GET", "/public/map")[1] == [{"city": "Mumbai", "lat": 19.076, "lng": 72.8777, "centres": [],
                                               "hospitals": [{"name": "Test Hospital", "requests": [{"blood_group": "A+", "units": 2, "urgency": "urgent"}]}]}]


def test_leaderboard_is_opt_in_and_can_be_left(anyone, join, admin):
    first, second = join(), join()
    give(first, admin), give(second, admin)
    assert anyone("GET", "/public/leaderboard")[1] == []
    label = first("PATCH", "/me", {"leaderboard": True})[1]["public_label"]
    assert anyone("GET", "/public/leaderboard?range=month")[1] == [{"rank": 1, "label": label, "blood_group": "O-", "donations": 1}]
    second("PATCH", "/me", {"leaderboard": True})
    assert [r["rank"] for r in anyone("GET", "/public/leaderboard")[1]] == [1, 1]  # a tie is a tie
    assert first("PATCH", "/me", {"leaderboard": False})[1]["public_label"] is None
    assert len(anyone("GET", "/public/leaderboard")[1]) == 1
    assert anyone("GET", "/public/leaderboard?range=week")[0] == 422


def test_rare_counts_hide_small_numbers(anyone, join, admin):
    find = lambda key: next(t for t in anyone("GET", "/public/rare")[1]["types"] if t["type"] == key)
    assert (find("bombay")["donors"], find("bombay")["cities"]) == (0, [])
    donors = [join() for _ in range(3)]
    donors[0]("PATCH", "/me", {"rare_type": "bombay"})
    assert (find("bombay")["donors"], find("bombay")["confirmed"], find("bombay")["cities"]) == (None, False, [{"city": "Pune", "donors": None}])
    assert find("O-")["cities"] == [{"city": "Pune", "donors": 3}]
    person = next(p for p in admin("GET", "/admin/people")[1] if p["rare_type"])
    assert admin("POST", f"/donors/{person['id']}/confirm-rare")[0] == 204
    assert donors[0]("GET", "/me")[1]["rare_confirmed"] is True
    assert donors[0]("PATCH", "/me", {"rare_type": "rhnull"})[1]["rare_confirmed"] is False  # a new claim needs a new check
    assert donors[0]("PATCH", "/me", {"rare_type": "gold"})[0] == 422


@pytest.mark.parametrize("question,expected", [
    ("What blood types are critically low?", "Critical"), ("How much O negative is there?", "holds 3 of the 40"), ("Can A+ give to O-?", "cannot"),
    ("can O- receive from A+", "cannot"), ("Can O\u2212 donate to AB positive", "can be given"), ("who can receive B-", "B\u2212, B+, AB\u2212, AB+"),
    ("How often can I donate?", "90 days"), ("Am I old enough?", "18 to 65"), ("Who can give blood?", "at most 60 for a first donation"), ("nearest centre to Nashik", "Test Centre in Pune, about"), ("Who sees my phone number?", "only after you offer"),
    ("My father is bleeding, help", "112"), ("Are you an AI?", "not an AI"), ("How do I register as a donor?", "Register"), ("tell me a joke", "do not know")])
def test_assistant_answers_from_stock_and_rules(app, anyone, admin, question, expected):
    stock(admin, "O-", 3)
    db.session.add(Centre(name="Test Centre", city="Pune"))
    db.session.commit()
    status, body = anyone("POST", "/assistant", {"question": question})
    assert status == 200 and expected in body["answer"]


def test_assistant_refuses_empty_and_long_questions(anyone):
    assert anyone("POST", "/assistant", {"question": " "})[0] == 422
    assert anyone("POST", "/assistant", {"question": "x" * 301})[0] == 422


# --- donors and accounts

def test_booking_keeps_the_centre_and_time(app, anyone, join):
    db.session.add(Centre(name="Test Centre", city="Pune"))
    db.session.commit()
    centre = anyone("GET", "/public/centres")[1]["centres"][0]
    donor = join()
    assert "centre_id" in donor("POST", "/donations", {"date": day(1), "centre_id": 99})[1]["fields"]
    assert "slot" in donor("POST", "/donations", {"date": day(1), "slot": "03:00"})[1]["fields"]
    status, body = donor("POST", "/donations", {"date": day(1), "centre_id": centre["id"], "slot": "09:00"})
    assert status == 201 and (body["centre"]["name"], body["slot"]) == ("Test Centre", "09:00")


def test_travel_distance_limits_what_a_donor_and_a_hospital_see(join, hospital):
    request_id = ask(hospital)  # Mumbai, 120 km from Pune
    donor = join()
    assert len(donor("GET", "/opportunities")[1]) == 1 and hospital("GET", "/requests")[1][0]["donors_ready"] == 1
    donor("PATCH", "/me", {"max_km": 50})
    assert donor("GET", "/opportunities")[1] == [] and hospital("GET", f"/requests/{request_id}/matches")[1] == []
    assert hospital("GET", "/matches?group=A%2B")[1] == []
    donor("PATCH", "/me", {"max_km": None})
    assert hospital("GET", "/matches?group=A%2B")[1] == [{"city": "Pune", "donors": 1, "distance_km": 120}]
    assert hospital("GET", "/matches?group=Z")[0] == 422
    assert donor("PATCH", "/me", {"max_km": 5})[0] == 422


def test_a_tested_blood_group_and_a_confirmed_name_cannot_be_changed(join, hospital, admin):
    donor = join()
    assert donor("PATCH", "/me", {"blood_group": "A+", "name": "New Name"})[1]["blood_group"] == "A+"
    give(donor, admin)
    assert "blood_group" in donor("PATCH", "/me", {"blood_group": "O-"})[1]["fields"]
    assert donor("GET", "/me")[1]["blood_group"] == "A+"
    assert "name" in hospital("PATCH", "/me", {"name": "Another Hospital"})[1]["fields"]


def test_changing_a_password_signs_out_other_devices(app, anyone, join):
    donor = join(email="p@example.com")
    other = Client(app, anyone("POST", "/login", {"email": "p@example.com", "password": PASSWORD})[1]["token"])
    assert "current_password" in donor("POST", "/me/password", {"current_password": "wrong", "new_password": "another long one"})[1]["fields"]
    assert "new_password" in donor("POST", "/me/password", {"current_password": PASSWORD, "new_password": "short"})[1]["fields"]
    status, body = donor("POST", "/me/password", {"current_password": PASSWORD, "new_password": "another long one"})
    assert status == 200 and Client(app, body["token"])("GET", "/me")[0] == 200
    assert other("GET", "/me")[0] == donor("GET", "/me")[0] == 401
    assert anyone("POST", "/login", {"email": "p@example.com", "password": PASSWORD})[0] == 401


def test_export_holds_only_your_own_records(join, hospital):
    request_id = ask(hospital, notes="Ward 4")
    donor, other = join(), join()
    donor("POST", f"/requests/{request_id}/offer")
    body = donor("GET", "/me/export")[1]
    assert body["account"]["email"] == "donor1@example.com" and len(body["offers"]) == 1 and "Ward 4" not in str(body)
    assert other("GET", "/me/export")[1]["offers"] == []
    assert hospital("GET", "/me/export")[1]["requests"][0]["notes"] == "Ward 4"


# --- hospitals and administrators

def test_notes_reach_the_blood_bank_and_nobody_else(anyone, join, hospital, admin):
    ask(hospital, contact="Dr Test", notes="Ward 4")
    assert admin("GET", "/requests")[1][0]["notes"] == "Ward 4"
    assert "Ward 4" not in str(join()("GET", "/opportunities")[1]) + str(anyone("GET", "/public/requests")[1])
    assert "notes" in hospital("POST", "/requests", {"blood_group": "A+", "units": 1, "urgency": "urgent", "needed_by": day(1), "notes": "x" * 301})[1]["fields"]


def test_forecast_is_a_plain_average_with_its_own_record():
    steady = forecast([4] * 16)
    assert (steady["next"], steady["error"]) == (4, 0)
    jump = forecast([0] * 12 + [8, 8, 8, 8])
    assert jump["next"] == 8 and jump["would_have_said"][-1] == 6 and jump["error"] == pytest.approx((8 + 6 + 4 + 2) / 12, abs=.05)


def test_analytics_adds_up_the_records(app, hospital, admin):
    stock(admin, "O+", 10)
    first, second = ask(hospital), ask(hospital, blood_group="O+", units=5)
    admin("POST", f"/requests/{first}/fulfil", {"use": {"O+": 2}})
    hospital("POST", f"/requests/{second}/cancel")
    body = admin("GET", "/admin/analytics?days=30")[1]
    assert (body["requests"], body["closed"], body["fulfilled_share"], body["most_wanted"]) == (2, 2, 50, "O+")
    assert next(g for g in body["groups"] if g["blood_group"] == "O+") == {"blood_group": "O+", "received": 10, "issued": 2}
    assert body["forecast"]["groups"]["O+"]["actual"][-1] == body["forecast"]["groups"]["all"]["actual"][-1] == 2
    assert len(body["forecast"]["weeks"]) == len(body["forecast"]["groups"]["all"]["actual"]) + body["forecast"]["ahead"]
    assert admin("GET", "/admin/analytics?days=5")[0] == 422


def test_alerts_follow_the_rate_of_use(app, join, hospital, admin):
    for group, units in {"O-": 40, "O+": 24, "A-": 25, "A+": 50, "B-": 25, "B+": 50, "AB-": 15, "AB+": 4}.items():
        stock(admin, group, units)
    r = Request(hospital_id=User.query.filter_by(role="hospital").first().id, blood_group="O+", units=20, urgency="urgent", needed_by=date.today(), status="fulfilled", closed_at=now())
    db.session.add(r)
    db.session.flush()
    db.session.add(StockChange(blood_group="O+", change=-20, reason="Issued", request_id=r.id, at=now() - timedelta(days=3)))
    db.session.commit()
    join(blood_group="AB+")
    rows = {r["blood_group"]: r for r in admin("GET", "/admin/alerts")[1]}
    assert list(rows) == ["AB+"]  # O+ holds 24 and loses 5 a week, so it stays above 10 for two weeks
    assert (rows["AB+"]["days_to_critical"], rows["AB+"]["same_group_ready"]) == (0, 1)
    stock(admin, "O+", -10)
    rows = {r["blood_group"]: r for r in admin("GET", "/admin/alerts")[1]}
    assert rows["O+"]["per_week"] == 5 and rows["O+"]["days_to_critical"] == 6


def test_reminders_can_be_added_and_finished(admin):
    assert admin("POST", "/admin/reminders", {"blood_group": "O-", "note": ""})[0] == 422
    r = admin("POST", "/admin/reminders", {"blood_group": "O-", "note": "Call donors"})[1]
    assert [x["note"] for x in admin("GET", "/admin/reminders")[1]] == ["Call donors"]
    assert admin("DELETE", f"/admin/reminders/{r['id']}")[0] == 204
    assert admin("DELETE", f"/admin/reminders/{r['id']}")[0] == 404


def test_deleting_a_donor_who_uses_every_option(app, join, hospital, admin):
    donor = join()
    donor("PATCH", "/me", {"leaderboard": True, "rare_type": "bombay", "max_km": 500})
    give(donor, admin)
    donor("POST", f"/requests/{ask(hospital)}/offer")
    assert donor("DELETE", "/me")[0] == 204
    assert Donation.query.count() == 0 and User.query.filter_by(role="donor").count() == 0
