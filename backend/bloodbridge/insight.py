"""What administrators see: people, shortages ahead, and what the records add up to."""
from datetime import date, datetime, time, timedelta

from flask import abort, g, jsonify, request
from sqlalchemy import func

from .auth import signed_in
from .models import Donation, Reminder, Request, Stock, StockChange, User, db, now
from .public import stock_groups
from .routes import DONATION, Form, api, ready_donors
from .rules import CRITICAL, GROUPS, can_give

WEEKS, BASIS, AHEAD = 12, 4, 2  # weeks shown, weeks averaged, weeks forecast


# --- forecast ---------------------------------------------------------------

def weekly_issued(weeks):
    """Units issued to hospitals per group in each of the last weeks, oldest first. The last one ends now."""
    end = now()
    out = {b: [0] * weeks for b in GROUPS}
    for c in StockChange.query.filter(StockChange.change < 0, StockChange.request_id.isnot(None), StockChange.at > end - timedelta(weeks=weeks)):
        out[c.blood_group][weeks - 1 - max(0, (end - c.at).days) // 7] -= c.change
    return out


def forecast(series):
    """The mean of the last four weeks. The same rule is run on every past week, and its average miss is the band around it."""
    mean = lambda part: sum(part) / len(part)
    past = [mean(series[i - BASIS:i]) for i in range(BASIS, len(series))]
    actual = series[BASIS:]
    error = mean([abs(p - a) for p, a in zip(past, actual)])
    return {"actual": actual, "would_have_said": [round(p, 1) for p in past], "next": round(mean(series[-BASIS:]), 1), "error": round(error, 1), "average": round(mean(actual), 1)}


@api.get("/admin/analytics")
@signed_in("admin")
def analytics():
    days = request.args.get("days", "30")
    if days not in ("7", "30", "90", "180"):
        abort(422, "Choose 7, 30, 90 or 180 days.")
    days, end = int(days), now()
    start = end - timedelta(days=days)
    made = lambda a, b: Request.query.filter(Request.created_at > a, Request.created_at <= b)
    requests = made(start, end).all()
    closed = [r for r in requests if r.status != "open"]
    done = [r for r in closed if r.status == "fulfilled"]
    hours = [(r.closed_at - r.created_at).total_seconds() / 3600 for r in done]
    wanted = {b: sum(r.units for r in requests if r.blood_group == b) for b in GROUPS}
    moved = {b: {"blood_group": b, "received": 0, "issued": 0} for b in GROUPS}
    for c in StockChange.query.filter(StockChange.at > start):
        if c.request_id:
            moved[c.blood_group]["issued"] -= c.change
        elif c.change > 0:
            moved[c.blood_group]["received"] += c.change
    cities = {}
    for r in requests:
        row = cities.setdefault(r.hospital.city, {"city": r.hospital.city, "requests": 0, "units": 0, "open": 0})
        row["requests"] += 1
        row["units"] += r.units
        row["open"] += r.status == "open"
    # donors registered by the end of each of the last six months
    joined, months, first = [d for (d,) in db.session.query(User.created_at).filter_by(role="donor")], [], date.today().replace(day=1)
    for _ in range(6):
        after = (first + timedelta(days=32)).replace(day=1)
        months.append({"month": first.isoformat(), "donors": sum(j < datetime.combine(after, time()) for j in joined)})
        first = (first - timedelta(days=1)).replace(day=1)
    series = weekly_issued(WEEKS + BASIS)
    series["all"] = [sum(week) for week in zip(*series.values())]
    monday = date.today() - timedelta(days=6)
    return jsonify(
        days=days, requests=len(requests), requests_before=made(start - timedelta(days=days), start).count(),
        fulfilled_share=round(100 * len(done) / len(closed)) if closed else None, closed=len(closed),
        hours_to_fulfil=round(sum(hours) / len(hours), 1) if hours else None, most_wanted=max(wanted, key=wanted.get) if requests else None,
        urgency={u: sum(r.urgency == u for r in requests) for u in ("critical", "urgent", "routine")}, groups=list(moved.values()),
        cities=sorted(cities.values(), key=lambda c: (-c["units"], c["city"])), donors=months[::-1],
        forecast={"weeks": [(monday - timedelta(weeks=i)).isoformat() for i in range(WEEKS - 1, -1 - AHEAD, -1)], "basis": BASIS, "ahead": AHEAD, "groups": {b: forecast(s) for b, s in series.items()}})


# --- shortages --------------------------------------------------------------

@api.get("/admin/alerts")
@signed_in("admin")
def alerts():
    """Groups that are short, or will be within two weeks if blood keeps leaving at the recent rate and none comes in."""
    end, rows = now(), []
    used, ready = weekly_issued(BASIS), ready_donors()
    changes = {}
    for c in StockChange.query.filter(StockChange.at > end - timedelta(days=28)):
        changes.setdefault(c.blood_group, []).append(c)
    for s in stock_groups():
        b, units = s["blood_group"], s["units"]
        rate, floor = sum(used[b]) / (7 * BASIS), s["target"] * CRITICAL
        ahead = [max(0, round(units - rate * d, 1)) for d in range(15)]
        days = next((d for d, u in enumerate(ahead) if u <= floor), None)
        if s["level"] not in ("critical", "low") and days is None:
            continue
        history = [units - sum(c.change for c in changes.get(b, []) if c.at > end - timedelta(days=d)) for d in range(28, -1, -4)]
        rows.append({**s, "critical_at": floor, "per_week": round(rate * 7, 1), "history": history, "ahead": ahead[2::2], "days_to_critical": days,
                     "donors_ready": sum(can_give(d.blood_group, b) for d in ready), "same_group_ready": sum(d.blood_group == b for d in ready)})
    rows.sort(key=lambda r: (r["level"] != "critical", r["days_to_critical"] if r["days_to_critical"] is not None else 99, r["units"] / r["target"]))
    return jsonify(rows)


def reminder_out(r):
    return {"id": r.id, "blood_group": r.blood_group, "note": r.note, "created_at": r.created_at.isoformat() + "Z"}


@api.get("/admin/reminders")
@signed_in("admin")
def reminders():
    return jsonify([reminder_out(r) for r in Reminder.query.order_by(Reminder.id.desc())])


@api.post("/admin/reminders")
@signed_in("admin")
def add_reminder():
    f = Form()
    r = Reminder(blood_group=f.choice("blood_group", GROUPS, "a blood group"), note=f.text("note", "a note", 200, 3))
    f.done()
    db.session.add(r)
    db.session.commit()
    return jsonify(reminder_out(r)), 201


@api.delete("/admin/reminders/<int:reminder_id>")
@signed_in("admin")
def finish_reminder(reminder_id):
    if not Reminder.query.filter_by(id=reminder_id).delete():
        abort(404, "This reminder is already gone.")
    db.session.commit()
    return "", 204


# --- people -----------------------------------------------------------------

@api.get("/admin/people")
@signed_in("admin")
def people():
    given = dict(db.session.query(Donation.donor_id, func.count(Donation.id)).filter_by(status="completed").group_by(Donation.donor_id).all())
    return jsonify([{"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "role": u.role, "city": u.city, "blood_group": u.blood_group, "verified": u.verified,
                     "available": u.available, "donations": given.get(u.id, 0), "rare_type": u.rare_type, "rare_confirmed": u.rare_confirmed,
                     "registered": u.created_at.isoformat() + "Z"} for u in User.query.filter(User.role != "admin").order_by(User.role.desc(), User.name)])


@api.post("/donors/<int:donor_id>/confirm-rare")
@signed_in("admin")
def confirm_rare(donor_id):
    d = User.query.filter_by(id=donor_id, role="donor").first()
    if not d or not d.rare_type:
        abort(404, "This donor has not declared a rare type.")
    d.rare_confirmed = True
    db.session.commit()
    return "", 204


@api.get("/admin/activity")
@signed_in("admin")
def activity():
    """The latest donations, requests, issues and registrations, with names, for staff only."""
    rows = [{"kind": "joined", "at": u.created_at, "text": f"{u.name} registered as a {u.role} in {u.city}."} for u in User.query.filter(User.role != "admin").order_by(User.created_at.desc()).limit(6)]
    rows += [{"kind": "request", "at": r.created_at, "blood_group": r.blood_group, "text": f"{r.hospital.name} asked for {r.units} {'unit' if r.units == 1 else 'units'}. {r.urgency.capitalize()}."}
             for r in Request.query.order_by(Request.created_at.desc()).limit(6)]
    for c in StockChange.query.order_by(StockChange.at.desc(), StockChange.id.desc()).limit(6):
        kind = "issued" if c.request_id else "donation" if c.reason == DONATION else "stock"
        rows.append({"kind": kind, "at": c.at, "blood_group": c.blood_group, "text": f"{c.reason}. {c.change:+d} {'unit' if abs(c.change) == 1 else 'units'}."})
    rows.sort(key=lambda r: r["at"], reverse=True)
    return jsonify([{**r, "at": r["at"].isoformat() + "Z"} for r in rows[:8]])
