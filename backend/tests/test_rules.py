from datetime import date

from bloodbridge.rules import GROUPS, age_on, can_give, distance_km, donors_for, stock_level

# The standard red-cell table, written out by hand.
RECEIVES = {
    "O-": "O-", "O+": "O- O+", "A-": "O- A-", "A+": "O- O+ A- A+", "B-": "O- B-", "B+": "O- O+ B- B+",
    "AB-": "O- A- B- AB-", "AB+": "O- O+ A- A+ B- B+ AB- AB+"}


def test_compatibility_matches_the_standard_table():
    assert {p: {d for d in GROUPS if can_give(d, p)} for p in GROUPS} == {p: set(d.split()) for p, d in RECEIVES.items()}


def test_own_group_is_used_first_and_o_negative_last():
    assert donors_for("A+") == ["A+", "O+", "A-", "O-"]
    assert donors_for("AB+")[0] == "AB+" and donors_for("AB+")[-1] == "O-"


def test_stock_levels():
    assert [stock_level(u, 100) for u in (0, 20, 21, 40, 41, 70, 71)] == ["critical", "critical", "low", "low", "adequate", "adequate", "surplus"]


def test_age_and_distance():
    assert age_on(date(2008, 12, 27), date(2026, 12, 26)) == 17
    assert age_on(date(2008, 12, 26), date(2026, 12, 26)) == 18
    assert distance_km("Pune", "Pune") == 0
    assert 1140 <= distance_km("Mumbai", "Delhi") <= 1160
