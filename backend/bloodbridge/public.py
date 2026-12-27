"""What anyone can see without an account. No donor is ever named here."""
import re
from datetime import date

from flask import abort, current_app, jsonify, request
from sqlalchemy import func

from .models import Centre, Donation, Request, Stock, StockChange, User, db, now
from .routes import DONATION, Form, api, by_distance, by_urgency, ready_donors, request_out
from .rules import CITIES, DEFAULT_TARGETS, FIRST_TIME_MAX_AGE, GROUPS, INTERVAL_DAYS, MAX_AGE, MIN_AGE, RARE_TYPES, SLOTS, can_give, distance_km, donors_for, stock_level

FEW = 3  # smaller counts are not published, because one donor in one city could be recognised


def few(n):
    """The number, or nothing when it is small enough to point at someone."""
    return n if n >= FEW or n == 0 else None


def stock_groups():
    stock = {s.blood_group: s for s in Stock.query}
    changed = dict(db.session.query(StockChange.blood_group, func.max(StockChange.at)).group_by(StockChange.blood_group).all())
    needed = dict(db.session.query(Request.blood_group, func.sum(Request.units)).filter_by(status="open").group_by(Request.blood_group).all())
    groups = []
    for b in GROUPS:
        units, target = (stock[b].units, stock[b].target) if b in stock else (0, DEFAULT_TARGETS[b])
        groups.append({"blood_group": b, "units": units, "target": target, "level": stock_level(units, target), "requested": int(needed.get(b, 0)),
                       "changed_at": changed[b].isoformat() + "Z" if b in changed else None})
    return groups


@api.get("/public/overview")
def public_overview():
    """What the public pages show: stock against its targets, real totals, open requests and recent activity. No donor is named."""
    hospitals = User.query.filter_by(role="hospital", verified=True).order_by(User.name).all()
    requests_, ready = by_urgency(Request.query.filter_by(status="open")), ready_donors()
    return jsonify(
        demo=current_app.config["DEMO"], at=now().isoformat() + "Z", groups=stock_groups(), hospitals=[h.name for h in hospitals],
        totals={"donors": User.query.filter_by(role="donor").count(), "hospitals": len(hospitals), "open_requests": len(requests_),
                "donations": Donation.query.filter_by(status="completed").count(), "fulfilled": Request.query.filter_by(status="fulfilled").count()},
        requests=[{**request_out(r), "donors_ready": few(sum(m["donors"] for m in by_distance(ready, r.blood_group, r.hospital.city)))} for r in requests_[:6]], activity=recent_activity())


def recent_activity(limit=8):
    """The last requests and stock movements, by blood group only."""
    rows = [{"kind": "request", "blood_group": r.blood_group, "units": r.units, "at": r.created_at} for r in Request.query.order_by(Request.created_at.desc()).limit(limit)]
    for c in StockChange.query.order_by(StockChange.at.desc(), StockChange.id.desc()).limit(limit):
        kind = "issued" if c.request_id else "donation" if c.reason == DONATION else "stock"
        rows.append({"kind": kind, "blood_group": c.blood_group, "units": abs(c.change) if kind == "issued" else c.change, "at": c.at})
    rows.sort(key=lambda r: r["at"], reverse=True)
    return [{**r, "at": r["at"].isoformat() + "Z"} for r in rows[:limit]]


@api.get("/public/card/<code>")
def check_card(code):
    """For whoever scans a donor card. It confirms the card, and says nothing about the person."""
    donor = User.query.filter_by(card_code=code, role="donor").first()
    if not donor:
        abort(404, "This is not a current BloodBridge donor card.")
    return jsonify(valid=True, confirmed_by_staff=donor.verified, demo=donor.demo)


@api.get("/public/requests")
def public_requests():
    return jsonify([request_out(r) for r in by_urgency(Request.query.filter_by(status="open"))])


@api.get("/public/centres")
def centres():
    return jsonify(centres=[{"id": c.id, "name": c.name, "city": c.city} for c in Centre.query.order_by(Centre.city, Centre.name)], slots=SLOTS)


@api.get("/public/map")
def map_points():
    """Hospitals and donation centres by city. Positions are city centres, and donors are never on the map."""
    places = {}
    at = lambda city: places.setdefault(city, {"city": city, "lat": CITIES[city][0], "lng": CITIES[city][1], "hospitals": [], "centres": []})
    waiting = {}
    for r in by_urgency(Request.query.filter_by(status="open")):
        waiting.setdefault(r.hospital_id, []).append({"blood_group": r.blood_group, "units": r.units, "urgency": r.urgency})
    for h in User.query.filter_by(role="hospital", verified=True).order_by(User.name):
        at(h.city)["hospitals"].append({"name": h.name, "requests": waiting.get(h.id, [])})
    for c in Centre.query.order_by(Centre.name):
        at(c.city)["centres"].append(c.name)
    return jsonify(sorted(places.values(), key=lambda p: p["city"]))


@api.get("/public/leaderboard")
def leaderboard():
    """Completed donations of donors who chose to take part, under made-up names."""
    span, today = request.args.get("range", "all"), date.today()
    since = {"all": date.min, "year": today.replace(month=1, day=1), "month": today.replace(day=1)}.get(span)
    if since is None:
        abort(422, "Choose all, year or month.")
    rows = db.session.query(User.public_label, User.blood_group, func.count(Donation.id)).join(Donation, Donation.donor_id == User.id).filter(
        User.public_label.isnot(None), Donation.status == "completed", Donation.on >= since).group_by(User.id, User.public_label, User.blood_group).all()
    rows = sorted(rows, key=lambda r: (-r[2], r[0]))[:50]
    counts = [n for _, _, n in rows]
    return jsonify([{"rank": counts.index(n) + 1, "label": label, "blood_group": group, "donations": n} for label, group, n in rows])


@api.get("/public/rare")
def rare():
    """How many donors of each rare type there are, by city."""
    types = {"AB-": User.blood_group == "AB-", "B-": User.blood_group == "B-", "A-": User.blood_group == "A-", "O-": User.blood_group == "O-",
             **{key: User.rare_type == key for key in RARE_TYPES}}
    out = []
    for key, condition in types.items():
        found = db.session.query(User.city, func.count(User.id)).filter(User.role == "donor", condition).group_by(User.city).order_by(User.city).all()
        total = sum(n for _, n in found)
        out.append({"type": key, "name": RARE_TYPES.get(key, key), "donors": few(total),
                    "confirmed": User.query.filter(condition, User.rare_confirmed.is_(True)).count() >= 1 if key in RARE_TYPES else None,
                    "cities": [{"city": c, "donors": few(n)} for c, n in found]})
    return jsonify(types=out, few=FEW)


# --- the assistant ----------------------------------------------------------

GROUP = re.compile(r"\b(ab|a|b|o)[\s-]*(\+|\u2212|-|positive|negative|pos\b|neg\b|\+ve|-ve)", re.I)


def groups_in(text):
    return [m[1].upper() + ("+" if m[2].lower().startswith(("+", "p")) else "-") for m in GROUP.finditer(text)]


def names(groups):
    return ", ".join(g.replace("-", "\u2212") for g in groups)


def answer(question):
    """A guide, not an AI: it looks for known words and answers from the stock and the rules."""
    q, has = question.lower(), lambda *words: any(re.search(r"\b" + w, question.lower()) for w in words)
    named, stock = groups_in(question), {g["blood_group"]: g for g in stock_groups()}
    city = next((c for c in CITIES if c.lower() in q), None)
    link = lambda label, to: {"label": label, "to": to}
    if has("emergency", "ambulance", "dying", "bleeding", "accident", "112"):
        return "If someone is in danger now, call 112. BloodBridge is a demonstration and cannot send help.", None, [link("Open requests", "/emergency")]
    if len(named) >= 2 and has("give", "donate", "receive", "compatible", "match", "can"):
        giver, taker = (named[1], named[0]) if has("receive", "get", "take") else (named[0], named[1])
        verdict = "can" if can_give(giver, taker) else "cannot"
        return f"{names([giver])} red cells {verdict} be given to a patient with {names([taker])}. The hospital always cross-matches before a transfusion.", None, [link("See the whole matrix", "/compatibility")]
    if named and has("give", "donate", "receive", "compatible", "who", "match"):
        b = named[0]
        return f"{names([b])} red cells can go to {names(p for p in GROUPS if can_give(b, p))}. A patient with {names([b])} can receive {names(donors_for(b))}.", None, [link("See the whole matrix", "/compatibility")]
    if named:
        s = stock[named[0]]
        return f"The blood bank holds {s['units']} of the {s['target']} units it aims for.", s, [link("All stock", "/inventory")]
    if has("low", "critical", "short", "stock", "inventory", "units", "available"):
        bad = [g for g in stock.values() if g["level"] in ("critical", "low")]
        if not bad:
            return "No group is low right now. Every one is above 40% of its target.", None, [link("All stock", "/inventory")]
        worst = min(bad, key=lambda g: g["units"] / g["target"])
        critical, low = ([g["blood_group"] for g in bad if g["level"] == level] for level in ("critical", "low"))
        text = " ".join(filter(None, [critical and f"Critical: {names(critical)}.", low and f"Low: {names(low)}.", "The shortest is shown here."]))
        return text, worst, [link("All stock", "/inventory"), link("Open requests", "/emergency")]
    if has("rare", "bombay", "golden", "rh-?null"):
        return "Rare types are listed by group and city, never by name. A hospital reaches those donors by sending a request.", None, [link("Rare blood", "/rare-blood")]
    if has("often", "again", "wait", "interval", "between", "how long", "last donation"):
        return f"Men wait {INTERVAL_DAYS['male']} days between donations and women {INTERVAL_DAYS['female']}, under India's national guidelines. Your dashboard shows your own date.", None, [link("My schedule", "/dashboard/donor/schedule")]
    if has("eligib", "age", "old", "weigh", "tattoo", "can i donate", "can i give", "allowed", "requirement", "who can"):
        return f"Donors are {MIN_AGE} to {MAX_AGE} years old and in good health, and at most {FIRST_TIME_MAX_AGE} for a first donation. Staff check weight, haemoglobin and recent illness, surgery or tattoos on the day, so ask them about anything you are unsure of.", None, [link("Register", "/register")]
    if has("privacy", "private", "phone", "number", "who sees", "data", "delete"):
        return "A hospital sees your name and number only after you offer to help it. Blood bank staff can see them too. You can download or delete everything in Settings.", None, [link("Settings", "/dashboard/settings")]
    if has("near", "bank", "centre", "center", "where", "location", "closest", "hospital") or city:
        found = Centre.query.all()
        if not found:
            return "No donation centre is listed yet.", None, [link("Map", "/map")]
        if city:
            best = min(found, key=lambda c: distance_km(city, c.city))
            km = distance_km(city, best.city)
            return f"From {city}, the nearest donation centre is {best.name} in {best.city}{f', about {km} km away' if km else ''}.", None, [link("Book a visit", "/dashboard/donor/schedule"), link("Map", "/map")]
        return f"There are donation centres in {', '.join(sorted({c.city for c in found}))}. Tell me your city and I will find the nearest.", None, [link("Map", "/map")]
    if has("request", "need", "ask for blood", "waiting"):
        n = Request.query.filter_by(status="open").count()
        return f"{n} {'request is' if n == 1 else 'requests are'} open. Hospitals send them from their dashboard once an administrator has confirmed the hospital.", None, [link("Open requests", "/emergency")]
    if has("register", "sign up", "join", "become", "donor", "start"):
        return "Choose Register, then Donor. You need an email, a mobile number, your city, blood group, sex and date of birth. It takes about two minutes.", None, [link("Register", "/register")]
    if has(r"ai\b", "bot", "robot", "human", "who are you", "what are you"):
        return "I am a simple guide, not an AI. I look for words I know and answer from the current stock and the donor rules.", None, []
    return None


@api.post("/assistant")
def assistant():
    f = Form()
    question = f.text("question", "a question", 300)
    f.done()
    text, stock, links = answer(question) or (
        "I do not know that one. I can answer questions about stock levels, which groups match, who can give blood, how often, donation centres and your privacy.", None, [])
    return jsonify(answer=text, stock=stock, links=links, at=now().isoformat() + "Z")
