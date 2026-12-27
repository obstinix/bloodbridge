import threading
from datetime import date, timedelta

import pytest

from bloodbridge import create_app
from bloodbridge.models import Donation, Session, Stock, StockChange, User, db

from .conftest import PASSWORD, Client, donor_body


def day(n):
    return (date.today() + timedelta(days=n)).isoformat()


def ask(hospital, **over):
    status, body = hospital("POST", "/requests", {"blood_group": "A+", "units": 2, "urgency": "urgent", "needed_by": day(2), **over})
    assert status == 201, body
    return body["id"]


def stock(admin, group, change):
    assert admin("POST", "/stock", {"blood_group": group, "change": change, "reason": "Test stock"})[0] == 204


def units(anyone, group):
    return next(g["units"] for g in anyone("GET", "/summary")[1]["groups"] if g["blood_group"] == group)


# --- the whole journey

def test_a_donation_reaches_a_patient(anyone, join, hospital, admin):
    donor = join()
    assert donor("POST", "/donations", {"date": day(0)})[0] == 201
    booked = admin("GET", "/admin")[1]["donations"][0]
    assert admin("POST", f"/donations/{booked['id']}/complete")[0] == 204
    assert units(anyone, "O-") == 1
    me = donor("GET", "/me")[1]
    assert me["donations"] == 1 and me["eligible_from"] == day(90)

    request_id = ask(hospital, units=1)
    assert admin("POST", f"/requests/{request_id}/fulfil", {"use": {"O-": 1}})[1]["status"] == "fulfilled"
    assert units(anyone, "O-") == 0
    assert hospital("GET", "/requests")[1][0]["status"] == "fulfilled"
    assert [c["change"] for c in admin("GET", "/admin")[1]["changes"]] == [-1, 1]


def test_a_donor_offers_and_the_hospital_can_call(join, hospital, admin):
    request_id = ask(hospital)
    donor, other = join(), join(blood_group="B+")
    assert [r["id"] for r in donor("GET", "/opportunities")[1]] == [request_id]
    assert donor("GET", "/opportunities")[1][0]["distance_km"] == 120
    assert other("GET", "/opportunities")[1] == []
    assert hospital("GET", "/requests")[1][0]["offers"] == []
    assert donor("POST", f"/requests/{request_id}/offer")[0] == 204
    assert donor("POST", f"/requests/{request_id}/offer")[0] == 204
    assert hospital("GET", "/requests")[1][0]["offers"] == [{"name": "Donor 1", "phone": "+919876543210", "blood_group": "O-", "city": "Pune"}]
    assert other("POST", f"/requests/{request_id}/offer")[0] == 409
    assert donor("DELETE", f"/requests/{request_id}/offer")[0] == 204
    assert hospital("GET", "/requests")[1][0]["offers"] == []


# --- privacy

def test_matches_count_donors_without_naming_them(join, hospital):
    request_id = ask(hospital)
    join(), join(city="Mumbai"), join(blood_group="B-"), join()("PATCH", "/me", {"available": False})
    assert hospital("GET", f"/requests/{request_id}/matches")[1] == [{"city": "Mumbai", "donors": 1, "distance_km": 0}, {"city": "Pune", "donors": 1, "distance_km": 120}]


def test_public_summary_has_no_people(anyone, join, hospital):
    join(), ask(hospital)
    text = str(anyone("GET", "/summary")[1])
    assert "Donor 1" not in text and "Test Hospital" not in text and "987654" not in text


def test_public_overview_names_no_donor(anyone, join, hospital, admin):
    donor = join()
    donor("POST", "/requests/%d/offer" % ask(hospital))
    stock(admin, "O-", 3)
    status, body = anyone("GET", "/public/overview")
    assert status == 200 and body["requests"][0]["hospital"] == "Test Hospital"
    assert "Donor 1" not in str(body) and "987654" not in str(body) and "@" not in str(body)


def test_a_card_confirms_itself_and_nothing_else(anyone, join, hospital, admin):
    donor = join(name="Hidden Name")
    code = donor("GET", "/me/card")[1]["code"]
    assert anyone("GET", f"/public/card/{code}") == (200, {"valid": True, "confirmed_by_staff": False, "demo": False})
    donor("POST", "/donations", {"date": day(0)})
    admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")
    assert anyone("GET", f"/public/card/{code}")[1]["confirmed_by_staff"] is True
    assert donor("GET", "/me/card")[1]["donations"] == 1
    donor("DELETE", "/me")
    assert anyone("GET", f"/public/card/{code}")[0] == 404
    assert anyone("GET", "/public/card/guess")[0] == 404


def test_accounts_are_separate(app, join, hospital, admin):
    request_id = ask(hospital)
    donor, second = join(), join()
    donor("POST", "/donations", {"date": day(1)})
    donation = donor("GET", "/donations")[1][0]["id"]
    assert second("GET", "/donations")[1] == []
    assert second("POST", f"/donations/{donation}/cancel")[0] == 404
    body = {"role": "hospital", "name": "Other", "email": "o@example.com", "phone": "9876543210", "city": "Delhi", "password": PASSWORD}
    other = Client(app, Client(app)("POST", "/register", body)[1]["token"])
    assert other("GET", "/requests")[1] == []
    assert other("GET", f"/requests/{request_id}/matches")[0] == 404
    assert other("POST", f"/requests/{request_id}/cancel")[0] == 404
    assert other("POST", "/requests", {"blood_group": "A+", "units": 1, "urgency": "urgent", "needed_by": day(1)})[0] == 403  # not verified


@pytest.mark.parametrize("method,path,roles", [
    ("GET", "/me", "dha"), ("GET", "/donations", "d"), ("POST", "/donations", "d"), ("GET", "/opportunities", "d"), ("POST", "/requests/1/offer", "d"),
    ("GET", "/requests", "ha"), ("POST", "/requests", "h"), ("POST", "/requests/1/cancel", "h"), ("GET", "/requests/1/matches", "ha"),
    ("POST", "/requests/1/fulfil", "a"), ("GET", "/admin", "a"), ("POST", "/hospitals/1/verify", "a"), ("POST", "/donations/1/complete", "a"), ("POST", "/stock", "a"),
    ("GET", "/me/card", "d"), ("POST", "/stock/target", "a"), ("GET", "/matches", "h"), ("POST", "/me/password", "dha"), ("GET", "/me/export", "dha"),
    ("GET", "/admin/analytics", "a"), ("GET", "/admin/alerts", "a"), ("GET", "/admin/reminders", "a"), ("POST", "/admin/reminders", "a"), ("DELETE", "/admin/reminders/1", "a"),
    ("GET", "/admin/people", "a"), ("GET", "/admin/activity", "a"), ("POST", "/donors/1/confirm-rare", "a")])
def test_every_route_checks_the_role(anyone, join, hospital, admin, method, path, roles):
    assert anyone(method, path, {})[0] == 401
    for key, client in (("d", join()), ("h", hospital), ("a", admin)):
        assert (client(method, path, {})[0] == 403) == (key not in roles), key


def test_deleting_an_account_removes_the_person_but_not_the_stock(app, anyone, join, hospital, admin):
    donor = join()
    donor("POST", "/donations", {"date": day(0)})
    admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")
    donor("POST", f"/requests/{ask(hospital)}/offer")
    assert donor("DELETE", "/me")[0] == 204
    assert donor("GET", "/me")[0] == 401
    assert User.query.filter_by(role="donor").count() == Donation.query.count() == 0
    assert units(anyone, "O-") == 1
    admin("POST", f"/requests/{ask(hospital, units=1)}/fulfil", {"use": {"O-": 1}})
    assert hospital("DELETE", "/me")[0] == 204
    assert StockChange.query.count() == 2


# --- signing in

def test_sessions_can_be_ended_and_tokens_are_not_stored(app, join):
    donor = join()
    assert donor.token not in [s.token_hash for s in Session.query]
    assert donor("POST", "/logout")[0] == 204
    assert donor("GET", "/me")[0] == 401


def test_wrong_passwords_are_limited_even_for_unknown_emails(anyone, join):
    join()
    for email in ("donor1@example.com", "nobody@example.com"):
        answers = [anyone("POST", "/login", {"email": email, "password": "wrong password"}) for _ in range(9)]
        assert [a[0] for a in answers] == [401] * 8 + [429]
    assert anyone("POST", "/login", {"email": "donor1@example.com", "password": PASSWORD})[0] == 429


def test_expired_sessions_stop_working(app, join):
    donor = join()
    Session.query.update({"expires_at": Session.expires_at.type.python_type(2020, 1, 1)})
    db.session.commit()
    assert donor("GET", "/me")[0] == 401


# --- input

@pytest.mark.parametrize("field,value", [
    ("name", ""), ("name", "x" * 101), ("name", 5), ("email", "nope"), ("email", None), ("phone", "12345"), ("city", "Atlantis"), ("city", []), ("password", "short"),
    ("password", "é" * 40), ("blood_group", "C+"), ("sex", "other"), ("birth_date", "1994-02-30"), ("birth_date", day(-17 * 365)), ("birth_date", "1950-01-01"), ("consent", False)])
def test_registration_names_the_bad_field(anyone, field, value):
    status, body = anyone("POST", "/register", donor_body(**{field: value}))
    assert status == 422 and list(body["fields"]) == [field]


def test_registration_cannot_make_an_administrator_or_reuse_an_email(anyone, join):
    assert anyone("POST", "/register", donor_body(role="admin"))[0] == 422
    join()
    status, body = anyone("POST", "/register", donor_body(1, email="DONOR1@example.com"))
    assert status == 409 and "email" in body["fields"]


@pytest.mark.parametrize("over", [{"units": 0}, {"units": -3}, {"units": 21}, {"units": 1.5}, {"units": "2"}, {"units": True}, {"blood_group": "Z"}, {"urgency": "now"}, {"needed_by": day(-1)}, {"needed_by": day(31)}])
def test_bad_requests_are_refused(hospital, over):
    status, body = hospital("POST", "/requests", {"blood_group": "A+", "units": 2, "urgency": "urgent", "needed_by": day(2), **over})
    assert status == 422 and list(body["fields"]) == list(over)


@pytest.mark.parametrize("path", ["/register", "/login", "/demo-login"])
@pytest.mark.parametrize("body", [None, [], "text", 5])
def test_odd_bodies_do_not_crash(anyone, path, body):
    assert anyone("POST", path, body)[0] in (400, 404)


# --- donation rules

def test_the_gap_between_donations_depends_on_sex(join, admin):
    for sex, gap in (("male", 90), ("female", 120)):
        donor = join(sex=sex)
        donor("POST", "/donations", {"date": day(0)})
        admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")
        assert donor("POST", "/donations", {"date": day(gap - 1)})[0] == 422
        assert donor("POST", "/donations", {"date": day(gap)})[0] == 201


def test_only_one_booking_and_not_before_its_day(join, admin):
    donor = join()
    assert donor("POST", "/donations", {"date": day(3)})[0] == 201
    assert donor("POST", "/donations", {"date": day(4)})[0] == 409
    donation = donor("GET", "/donations")[1][0]["id"]
    assert admin("POST", f"/donations/{donation}/complete")[0] == 409
    assert donor("POST", f"/donations/{donation}/cancel")[0] == 204
    assert admin("POST", f"/donations/{donation}/complete")[0] == 409
    assert donor("POST", "/donations", {"date": day(4)})[0] == 201


# --- issuing blood

def test_only_suitable_groups_and_exact_amounts(anyone, hospital, admin):
    stock(admin, "O-", 5), stock(admin, "B+", 5), stock(admin, "A-", 1)
    request_id = ask(hospital, units=3)
    fulfil = lambda use: admin("POST", f"/requests/{request_id}/fulfil", {"use": use})[0]
    assert fulfil({"B+": 3}) == 422
    assert fulfil({"O-": 2}) == 422
    assert fulfil({"O-": 5, "A-": -2}) == 422
    assert fulfil(None) == 422
    assert fulfil({"A-": 2, "O-": 1}) == 409  # one A- short: nothing may change
    assert (units(anyone, "O-"), units(anyone, "A-")) == (5, 1)
    assert hospital("GET", "/requests")[1][0]["status"] == "open"
    assert fulfil({"A-": 1, "O-": 2}) == 200
    assert fulfil({"O-": 3}) == 409
    assert (units(anyone, "O-"), units(anyone, "A-")) == (3, 0)


def test_two_administrators_cannot_issue_the_same_blood(app, anyone, hospital, admin):
    stock(admin, "O-", 1)
    ids = [ask(hospital, units=1) for _ in range(6)]
    codes = []

    def issue(request_id):
        with app.app_context():
            codes.append(Client(app, admin.token)("POST", f"/requests/{request_id}/fulfil", {"use": {"O-": 1}})[0])
    threads = [threading.Thread(target=issue, args=(i,)) for i in ids]
    [t.start() for t in threads], [t.join() for t in threads]
    assert sorted(codes) == [200] + [409] * 5
    db.session.expire_all()
    assert units(anyone, "O-") == 0


def test_stock_cannot_go_below_zero(admin):
    stock(admin, "O+", 3)
    assert admin("POST", "/stock", {"blood_group": "O+", "change": -4, "reason": "Expired"})[0] == 409
    assert admin("POST", "/stock", {"blood_group": "O+", "change": 0, "reason": "Nothing"})[0] == 422


def test_totals_and_levels_come_from_the_records(anyone, join, hospital, admin):
    group = lambda b: next(g for g in anyone("GET", "/public/overview")[1]["groups"] if g["blood_group"] == b)
    assert (group("O+")["units"], group("O+")["level"], group("O+")["changed_at"]) == (0, "critical", None)
    stock(admin, "O+", 11)
    assert group("O+")["level"] == "low"  # 22% of 50
    assert admin("POST", "/stock/target", {"blood_group": "O+", "target": 20})[0] == 204
    assert (group("O+")["target"], group("O+")["level"], group("O+")["units"]) == (20, "adequate", 11)
    assert admin("POST", "/stock/target", {"blood_group": "A+", "target": 0})[0] == 422
    join(), ask(hospital)
    totals = anyone("GET", "/public/overview")[1]["totals"]
    assert totals == {"donors": 1, "hospitals": 1, "open_requests": 1, "donations": 0, "fulfilled": 0}


def test_activity_is_newest_first(anyone, join, hospital, admin):
    donor = join()
    donor("POST", "/donations", {"date": day(0)})
    admin("POST", f"/donations/{donor('GET', '/donations')[1][0]['id']}/complete")
    ask(hospital)
    assert [(a["kind"], a["blood_group"]) for a in anyone("GET", "/public/overview")[1]["activity"]][1] == ("donation", "O-")


# --- running it

def test_demo_data_obeys_the_rules(tmp_path):
    app = create_app({"SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path / 'demo.db'}", "DATABASE_READY": True, "DEMO": True})
    demo = Client(app)
    for role in ("donor", "hospital", "admin"):
        client = Client(app, demo("POST", "/demo-login", {"role": role})[1]["token"])
        assert client("GET", "/me")[1]["demo"] is True
        assert client("DELETE", "/me")[0] == 403
    with app.app_context():
        for s in Stock.query:
            assert s.units == sum(c.change for c in StockChange.query.filter_by(blood_group=s.blood_group)) >= 0
            level = 0
            for c in StockChange.query.filter_by(blood_group=s.blood_group).order_by(StockChange.at):
                level += c.change
                assert level >= 0, (s.blood_group, c.at)
        for donor in User.query.filter_by(role="donor"):
            days = [d.on for d in Donation.query.filter_by(donor_id=donor.id).order_by(Donation.on)]
            assert all((b - a).days >= 90 for a, b in zip(days, days[1:]))
        db.engine.dispose()


def test_demo_login_is_off_by_default(anyone):
    assert anyone("POST", "/demo-login", {"role": "admin"})[0] == 404


def test_without_a_database_it_says_so(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert Client(create_app())("GET", "/health") == (503, {"error": "This server has no database yet."})
