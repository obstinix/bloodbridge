"""Medical and distance rules, kept apart from the web code so they are easy to check."""
from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

GROUPS = ("O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+")

# National Blood Transfusion Council (India) donor selection guidelines, 2017
MIN_AGE, MAX_AGE = 18, 65
# A first donation must happen by this age. People may have given blood elsewhere, so the site says it and staff check it.
FIRST_TIME_MAX_AGE = 60
INTERVAL_DAYS = {"male": 90, "female": 120}

# Units to aim for, until an administrator changes them. Common groups need more on the shelf.
DEFAULT_TARGETS = {"O-": 40, "O+": 50, "A-": 25, "A+": 50, "B-": 25, "B+": 50, "AB-": 15, "AB+": 20}
CRITICAL, LOW, SURPLUS = 0.2, 0.4, 0.7

# Phenotypes that the eight ABO and RhD groups do not describe.
RARE_TYPES = {"bombay": "Bombay (Oh)", "rhnull": "Rh-null"}
SLOTS = ("09:00", "11:30", "14:00", "16:30")

# City centres, so nobody has to share a precise location.
CITIES = {
    "Ahmedabad": (23.0225, 72.5714), "Bengaluru": (12.9716, 77.5946), "Bhopal": (23.2599, 77.4126),
    "Chandigarh": (30.7333, 76.7794), "Chennai": (13.0827, 80.2707), "Delhi": (28.6139, 77.2090),
    "Guwahati": (26.1445, 91.7362), "Hyderabad": (17.3850, 78.4867), "Jaipur": (26.9124, 75.7873),
    "Kochi": (9.9312, 76.2673), "Kolkata": (22.5726, 88.3639), "Lucknow": (26.8467, 80.9462),
    "Mumbai": (19.0760, 72.8777), "Nagpur": (21.1458, 79.0882), "Nashik": (19.9975, 73.7898),
    "Patna": (25.5941, 85.1376), "Pune": (18.5204, 73.8567), "Surat": (21.1702, 72.8311),
}


def can_give(donor, patient):
    """Red cells: the donor may carry no A, B or RhD antigen that the patient lacks."""
    antigens = lambda group: set(group.replace("O", "").replace("-", ""))
    return antigens(donor) <= antigens(patient)


def donors_for(patient):
    """Groups a patient can receive: their own first, then Rh-positive before the scarcer Rh-negative, and O- last."""
    usable = [g for g in GROUPS if can_give(g, patient)]
    return sorted(usable, key=lambda g: (g != patient, g.endswith("-"), sum(can_give(g, p) for p in GROUPS)))


def stock_level(units, target):
    share = units / target
    return "critical" if share <= CRITICAL else "low" if share <= LOW else "surplus" if share > SURPLUS else "adequate"


def distance_km(a, b):
    (lat1, lon1), (lat2, lon2) = CITIES[a], CITIES[b]
    h = sin(radians(lat2 - lat1) / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ** 2
    return round(2 * 6371 * asin(sqrt(h)))


def age_on(birth, day):
    return day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day))


def next_donation(sex, last):
    return last + timedelta(days=INTERVAL_DAYS[sex]) if last else None
