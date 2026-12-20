"""Fictional demo data for FOG MODE – Smart Train Connection Assistant.

All train names, numbers, running statuses, and schedules below are simulated
prototype data and must NOT be presented as verified live railway schedules.
"""

DATA_LABEL = "DEMO SIMULATION – NOT LIVE RAILWAY DATA"

STATIONS = [
    {"code": "MDU", "name": "Madurai", "role": "source"},
    {"code": "MAS", "name": "Chennai", "role": "interchange"},
    {"code": "SBC", "name": "Bengaluru", "role": "destination"},
]

FIRST_TRAIN_BASE = {
    "id": "leg-1",
    "train_number": "12636",
    "train_name": "Demo Pandian Express",
    "origin": "Madurai",
    "destination": "Chennai",
    "scheduled_departure_min": 17 * 60,  # 5:00 PM (1020)
    "scheduled_arrival_min": 20 * 60,    # 8:00 PM (1200)
    "default_delay_min": 40,             # ETA 8:40 PM
}

CONNECTING_TRAIN_BASE = {
    "id": "leg-2",
    "train_number": "12608",
    "train_name": "Demo Lalbagh Express",
    "origin": "Chennai",
    "destination": "Bengaluru",
    "scheduled_departure_min": 20 * 60 + 50,  # 8:50 PM (1250)
    "scheduled_arrival_min": 22 * 60 + 30,    # 10:30 PM (1350)
}

# Original transfer buffer = 20:50 - 20:00 = 50 minutes
ORIGINAL_BUFFER_MINUTES = (
    CONNECTING_TRAIN_BASE["scheduled_departure_min"]
    - FIRST_TRAIN_BASE["scheduled_arrival_min"]
)

ALTERNATIVE_TRAINS_BASE = [
    {
        "id": "alt-1",
        "option_label": "OPTION A",
        "train_name": "Demo Express 1",
        "train_number": "SIM-01",
        "origin": "Chennai",
        "destination": "Bengaluru",
        "departure_min": 21 * 60 + 30,  # 9:30 PM (1290)
        "arrival_min": 24 * 60 + 30,    # 12:30 AM next day (1470)
    },
    {
        "id": "alt-2",
        "option_label": "OPTION B",
        "train_name": "Demo Express 2",
        "train_number": "SIM-02",
        "origin": "Chennai",
        "destination": "Bengaluru",
        "departure_min": 22 * 60 + 15,  # 10:15 PM (1335)
        "arrival_min": 25 * 60,         # 1:00 AM next day (1500)
    },
]


def format_duration_text(minutes: int) -> str:
    if minutes < 0:
        return f"{abs(minutes)} min overdue"
    if minutes < 60:
        return f"{minutes} min"
    hrs = minutes // 60
    rem = minutes % 60
    return f"{hrs} hr" if rem == 0 else f"{hrs} hr {rem} min"
