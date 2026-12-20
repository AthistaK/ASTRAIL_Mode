"""Multi-stop intelligent journey risk engine, continuity validation & safety scoring.

Speaks in simple, everyday passenger language while keeping detailed factors
available in expandable explanations and the What-if Simulator.
"""

import re
from typing import Any, Dict, List

from app.services.demo_data import ALTERNATIVE_TRAINS_BASE, format_duration_text
from app.services.journey_service import format_time_12h


def parse_time_to_min(time_str: str, fallback: int = 1200) -> int:
    """Parse '5:00 PM' or '17:00' into minutes since midnight."""
    if not time_str:
        return fallback
    s = time_str.strip().upper()
    m12 = re.fullmatch(r"(\d{1,2}):(\d{2})\s*(AM|PM)", s)
    if m12:
        hr = int(m12.group(1))
        mn = int(m12.group(2))
        mer = m12.group(3)
        if 1 <= hr <= 12 and 0 <= mn <= 59:
            if mer == "AM":
                hr = 0 if hr == 12 else hr
            else:
                hr = 12 if hr == 12 else hr + 12
            return hr * 60 + mn

    m24 = re.fullmatch(r"(\d{1,2}):(\d{2})", s)
    if m24:
        hr = int(m24.group(1))
        mn = int(m24.group(2))
        if 0 <= hr <= 23 and 0 <= mn <= 59:
            return hr * 60 + mn
    return fallback


def is_valid_time_string(time_str: str) -> bool:
    if not time_str:
        return False
    s = time_str.strip().upper()
    return bool(
        re.fullmatch(r"(0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)", s)
        or re.fullmatch(r"([01]?\d|2[0-3]):[0-5]\d", s)
    )


def _norm_station_cmp(name: str) -> str:
    return re.sub(r"[^a-z]", "", (name or "").lower().replace("junction", "").replace("central", "").replace("egmore", "").replace("ksr", ""))


def validate_multi_leg_continuity(legs: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Validate station continuity, overnight timings, missing fields, and feasibility."""
    errors: List[str] = []
    warnings: List[str] = []
    connections_preview: List[Dict[str, Any]] = []

    if not legs:
        return {"valid": False, "errors": ["Please add at least one train ticket."], "warnings": [], "connections": []}

    for idx, leg in enumerate(legs, start=1):
        label = f"Train {idx}"
        if not str(leg.get("train_number", "")).strip():
            errors.append(f"{label}: Train number is missing.")
        if not str(leg.get("origin", "")).strip():
            errors.append(f"{label}: Boarding station is missing.")
        if not str(leg.get("destination", "")).strip():
            errors.append(f"{label}: Destination station is missing.")
        if not is_valid_time_string(str(leg.get("scheduled_departure", ""))):
            errors.append(f"{label}: Departure time is unclear (use e.g. 5:00 PM or 17:00).")
        if not is_valid_time_string(str(leg.get("scheduled_arrival", ""))):
            errors.append(f"{label}: Arrival time is unclear (use e.g. 8:00 PM or 20:00).")
        if (
            leg.get("origin")
            and leg.get("destination")
            and _norm_station_cmp(leg["origin"]) == _norm_station_cmp(leg["destination"])
        ):
            errors.append(f"{label}: Boarding and destination stations cannot be the same.")

    for i in range(len(legs) - 1):
        a = legs[i]
        b = legs[i + 1]
        dest_a = str(a.get("destination", "")).strip()
        orig_b = str(b.get("boarding_station") or b.get("origin", "")).strip()

        if dest_a and orig_b and _norm_station_cmp(dest_a) != _norm_station_cmp(orig_b):
            warnings.append(
                f"Station mismatch: Train {i + 1} arrives at {dest_a}, while Train {i + 2} departs from {orig_b}. Please confirm this transfer."
            )

        arr_a = parse_time_to_min(str(a.get("scheduled_arrival", "")), fallback=-1)
        dep_b = parse_time_to_min(str(b.get("scheduled_departure", "")), fallback=-1)
        if arr_a >= 0 and dep_b >= 0:
            overnight = False
            buffer_min = dep_b - arr_a
            if buffer_min < 0:
                if abs(buffer_min) > 180:
                    buffer_min += 1440
                    overnight = True
                    warnings.append(
                        f"Overnight connection detected between Train {i + 1} ({dest_a}) and Train {i + 2}."
                    )
                else:
                    warnings.append(
                        f"Tight or impossible timing: Train {i + 2} departs {abs(buffer_min)} min before Train {i + 1} arrives at {dest_a}."
                    )
            req = max(5, int(a.get("transfer_min_required", 15))) + max(0, int(b.get("boarding_cutoff_min", 5)))
            if 0 <= buffer_min < req:
                warnings.append(
                    f"Short transfer at {dest_a}: you have {buffer_min} minutes, but approximately {req} minutes may be needed (estimated)."
                )
            connections_preview.append(
                {
                    "from_leg": i + 1,
                    "to_leg": i + 2,
                    "station": dest_a,
                    "next_station": orig_b,
                    "buffer_minutes": buffer_min,
                    "estimated_required_minutes": req,
                    "is_overnight": overnight,
                    "stations_match": _norm_station_cmp(dest_a) == _norm_station_cmp(orig_b),
                    "transfer_is_estimated": True,
                }
            )

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "connections": connections_preview,
    }


def evaluate_connection(leg_a: Dict[str, Any], leg_b: Dict[str, Any]) -> Dict[str, Any]:
    """Evaluate transfer risk in plain, passenger-friendly language."""
    arr_a_sched = int(leg_a["arrival_min"])
    dep_b_sched = int(leg_b["departure_min"])
    if dep_b_sched < arr_a_sched and (arr_a_sched - dep_b_sched) > 180:
        dep_b_sched += 1440

    delay_a = max(0, int(leg_a.get("delay_minutes", 0)))
    delay_b = max(0, int(leg_b.get("delay_minutes", 0)))
    cancelled_a = bool(leg_a.get("is_cancelled", False))
    cancelled_b = bool(leg_b.get("is_cancelled", False))

    transfer_req = max(5, int(leg_a.get("transfer_min_required", 15)))
    cutoff_min = max(0, int(leg_b.get("boarding_cutoff_min", 5)))
    platform_a = leg_a.get("platform") if leg_a.get("platform_verified") else None
    platform_b = leg_b.get("platform") if leg_b.get("platform_verified") else None
    platform_note = None
    extra_platform_min = 0
    if platform_a and platform_b and str(platform_a) != str(platform_b):
        extra_platform_min = 5
        platform_note = f"Platform change verified (P{platform_a} to P{platform_b}) — allow about {extra_platform_min} extra minutes."

    required_effective = transfer_req + extra_platform_min + cutoff_min

    est_arr_a = arr_a_sched + delay_a
    est_dep_b = dep_b_sched + delay_b
    original_buffer = dep_b_sched - arr_a_sched
    remaining_buffer = est_dep_b - est_arr_a
    margin_above_required = remaining_buffer - required_effective

    reasons: List[str] = []

    if cancelled_a or cancelled_b:
        risk_level = "HIGH"
        status_label = "CONNECTION AT RISK"
        missed = True
        safety_score = 0
        if cancelled_a:
            reasons.append(f"Your first train ({leg_a['train_number']}) is marked cancelled.")
        if cancelled_b:
            reasons.append(f"Your next train ({leg_b['train_number']}) is marked cancelled.")
        headline = "One of your trains is cancelled."
        recommendation = "Check the available alternative trains right away."
    elif remaining_buffer < 0:
        risk_level = "HIGH"
        status_label = "CONNECTION AT RISK"
        missed = True
        safety_score = 5
        reasons.append(
            f"Your train arrives {abs(remaining_buffer)} minutes after your next train leaves {leg_a['destination']}."
        )
        if delay_a > 0:
            reasons.append(f"A {delay_a}-minute delay used up your {original_buffer}-minute planned wait.")
        headline = "You may miss your next train."
        recommendation = f"Check the available alternative trains from {leg_b['origin']}."
    elif remaining_buffer < max(10, required_effective - 5):
        risk_level = "HIGH"
        status_label = "HIGH RISK"
        missed = False
        safety_score = max(12, min(38, int(20 + remaining_buffer * 1.4)))
        reasons.append(
            f"You have {remaining_buffer} minutes, but approximately {required_effective} minutes may be needed to change trains."
        )
        if delay_a > 0:
            reasons.append(f"Your first train is delayed by {delay_a} minutes.")
        if delay_b > 0:
            reasons.append(f"Your next train is also delayed by {delay_b} minutes, giving a little extra time.")
        headline = "You may miss your next train."
        recommendation = f"Check the available alternative trains from {leg_b['origin']}."
    elif remaining_buffer < max(30, required_effective + 10):
        risk_level = "MEDIUM"
        status_label = "MEDIUM RISK"
        missed = False
        safety_score = max(42, min(72, int(45 + margin_above_required * 1.6)))
        reasons.append(
            f"You have {remaining_buffer} minutes. Approximately {required_effective} minutes may be needed at {leg_a['destination']} (estimated)."
        )
        if delay_a > 0:
            reasons.append(f"Your first train is delayed by {delay_a} minutes, leaving less time than planned ({original_buffer} min).")
        headline = "Your connection is tight — keep an eye on it."
        recommendation = "Be ready before arrival and view backup train options just in case."
    else:
        risk_level = "LOW"
        status_label = "LOW RISK"
        missed = False
        safety_score = max(75, min(98, int(75 + margin_above_required * 0.7)))
        reasons.append(
            f"You have {remaining_buffer} minutes to change trains, which is more than the estimated {required_effective} minutes needed."
        )
        if delay_a > 0:
            reasons.append(f"Even with a {delay_a}-minute delay, you still have comfortable time.")
        headline = "You appear to have enough time for your next train."
        recommendation = "Continue checking station announcements before arrival."

    if platform_note:
        reasons.append(platform_note)

    return {
        "from_leg_id": leg_a.get("id"),
        "to_leg_id": leg_b.get("id"),
        "station": leg_a["destination"],
        "risk_level": risk_level,
        "status_label": status_label,
        "connection_missed": missed,
        "safety_score": safety_score,
        "score_disclaimer": "Estimated time only — not live railway confirmation.",
        "original_buffer_minutes": original_buffer,
        "delay_a_minutes": delay_a,
        "delay_b_minutes": delay_b,
        "remaining_buffer_minutes": remaining_buffer,
        "estimated_required_transfer_minutes": required_effective,
        "transfer_min_required": transfer_req,
        "boarding_cutoff_min": cutoff_min,
        "platform_info": platform_note or "Platform numbers are not verified yet — check station boards.",
        "estimated_arrival": format_time_12h(est_arr_a),
        "estimated_arrival_min": est_arr_a,
        "connecting_departure": format_time_12h(est_dep_b),
        "headline": headline,
        "why_reasons": reasons,
        "recommendation": recommendation,
    }


def build_alternatives_for_connection(
    origin: str,
    destination: str,
    estimated_arrival_min: int,
    is_demo: bool = True,
) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []
    if origin.lower() == "chennai" and destination.lower() == "bengaluru":
        base = ALTERNATIVE_TRAINS_BASE
    else:
        base_dep_1 = ((estimated_arrival_min // 15) + 3) * 15
        base_dep_2 = base_dep_1 + 45
        base = [
            {
                "id": "alt-1",
                "option_label": "OPTION A",
                "train_name": f"Example Backup Train 1 ({origin} → {destination})",
                "train_number": "EST-01",
                "origin": origin,
                "destination": destination,
                "departure_min": base_dep_1,
                "arrival_min": base_dep_1 + 180,
            },
            {
                "id": "alt-2",
                "option_label": "OPTION B",
                "train_name": f"Example Backup Train 2 ({origin} → {destination})",
                "train_number": "EST-02",
                "origin": origin,
                "destination": destination,
                "departure_min": base_dep_2,
                "arrival_min": base_dep_2 + 195,
            },
        ]

    best_marked = False
    for alt in base:
        wait = int(alt["departure_min"]) - estimated_arrival_min
        dur = int(alt["arrival_min"]) - int(alt["departure_min"])
        if wait < 0:
            feasibility = "MISSED"
            why = f"Leaves {abs(wait)} minutes before you are expected to arrive at {origin}."
            recommended = False
        elif wait < 15:
            feasibility = "TIGHT"
            why = f"Only {wait} minutes wait at {origin} — a later train gives more time."
            recommended = False
        else:
            feasibility = "FEASIBLE"
            if not best_marked:
                recommended = True
                best_marked = True
                why = f"Earliest option with a comfortable {format_duration_text(wait)} wait at {origin}."
            else:
                recommended = False
                why = f"Extra safety option with a {format_duration_text(wait)} wait if delays increase."

        results.append(
            {
                "id": alt["id"],
                "option_label": alt["option_label"],
                "train_name": alt["train_name"],
                "train_number": alt["train_number"],
                "origin": alt["origin"],
                "destination": alt["destination"],
                "departure": format_time_12h(alt["departure_min"]),
                "arrival": format_time_12h(alt["arrival_min"]),
                "duration_minutes": dur,
                "waiting_time_minutes": wait,
                "waiting_time_label": format_duration_text(wait),
                "feasibility": feasibility,
                "recommended": recommended,
                "explanation": why,
                "data_source": "SIMULATED_DEMO",
                "is_demo": True,
                "disclaimer": "Example suggestion only — live schedules and seats are not connected. Confirm on official railway websites.",
            }
        )
    return results


def evaluate_full_journey(journey_row: Dict[str, Any], legs: List[Dict[str, Any]]) -> Dict[str, Any]:
    ordered = sorted(legs, key=lambda l: int(l["leg_order"]))
    formatted_legs: List[Dict[str, Any]] = []
    for leg in ordered:
        est_arr = int(leg["arrival_min"]) + int(leg.get("delay_minutes", 0))
        est_dep = int(leg["departure_min"]) + int(leg.get("delay_minutes", 0))
        formatted_legs.append(
            {
                **leg,
                "is_cancelled": bool(leg.get("is_cancelled", 0)),
                "platform_verified": bool(leg.get("platform_verified", 0)),
                "estimated_departure": format_time_12h(est_dep),
                "estimated_arrival": format_time_12h(est_arr),
            }
        )

    connections: List[Dict[str, Any]] = []
    for i in range(len(formatted_legs) - 1):
        connections.append(evaluate_connection(formatted_legs[i], formatted_legs[i + 1]))

    severity_rank = {"LOW": 0, "MEDIUM": 1, "HIGH": 2}
    if connections:
        primary_conn = max(
            connections,
            key=lambda c: (severity_rank.get(c["risk_level"], 0), int(c["connection_missed"]), -c["remaining_buffer_minutes"]),
        )
        alt_origin = primary_conn["station"]
        target_leg_idx = next(
            (idx for idx, l in enumerate(formatted_legs) if l["id"] == primary_conn["to_leg_id"]),
            1,
        )
        alt_dest = formatted_legs[target_leg_idx]["destination"]
        alternatives = build_alternatives_for_connection(
            origin=alt_origin,
            destination=alt_dest,
            estimated_arrival_min=primary_conn["estimated_arrival_min"],
            is_demo=bool(journey_row.get("is_demo", 0)),
        )
    else:
        primary_conn = None
        alternatives = []

    return {
        "id": journey_row["id"],
        "user_id": journey_row.get("user_id"),
        "title": journey_row["title"],
        "is_demo": bool(journey_row.get("is_demo", 0)),
        "is_active": bool(journey_row.get("is_active", 1)),
        "monitoring_status": journey_row.get("monitoring_status") or ("ACTIVE" if journey_row.get("is_active", 1) else "COMPLETED"),
        "last_checked_at": journey_row.get("last_checked_at"),
        "next_check_at": journey_row.get("next_check_at"),
        "data_source": journey_row.get("data_source", "USER_ENTERED"),
        "share_enabled": bool(journey_row.get("share_enabled", 0)),
        "share_token": journey_row.get("share_token") if journey_row.get("share_enabled") else None,
        "updated_at": journey_row["updated_at"],
        "legs": formatted_legs,
        "connections": connections,
        "primary_connection": primary_conn,
        "alternatives": alternatives,
    }
