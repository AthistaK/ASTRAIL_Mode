"""Core connection risk, buffer calculation, and journey recovery logic.

All timing math is centralized here so every endpoint shares identical arithmetic.
"""

from typing import List

from app.models import (
    AlternativeTrain,
    AlternativesResponse,
    ConnectionRisk,
    JourneyResponse,
    JourneyStatusResponse,
    RiskLevel,
    StationInfo,
    TrainLeg,
    UserSettings,
)
from app.services.demo_data import DATA_LABEL, ORIGINAL_BUFFER_MINUTES
from app.services.provider_base import DemoTrainStatusProvider, TrainStatusProvider

# Prototype thresholds (not official railway standards)
LOW_THRESHOLD_MIN = 30
MEDIUM_THRESHOLD_MIN = 10


def format_time_12h(minutes_from_midnight: int) -> str:
    """Format minutes since 00:00 as 'H:MM AM/PM' (wraps past midnight)."""
    wrapped = minutes_from_midnight % (24 * 60)
    hours24 = wrapped // 60
    mins = wrapped % 60
    period = "AM" if hours24 < 12 else "PM"
    hours12 = hours24 % 12
    if hours12 == 0:
        hours12 = 12
    return f"{hours12}:{mins:02d} {period}"


def format_duration(minutes: int) -> str:
    if minutes < 0:
        return f"{abs(minutes)} min overdue"
    if minutes < 60:
        return f"{minutes} min"
    hrs = minutes // 60
    rem = minutes % 60
    if rem == 0:
        return f"{hrs} hr"
    return f"{hrs} hr {rem} min"


def calculate_risk(delay_minutes: int, original_buffer: int = ORIGINAL_BUFFER_MINUTES) -> ConnectionRisk:
    remaining = original_buffer - delay_minutes
    missed = remaining < 0

    if remaining >= LOW_THRESHOLD_MIN:
        level: RiskLevel = "LOW"
        label = "LOW RISK"
        headline = "Connection looks comfortable"
        explanation = (
            f"With a {delay_minutes}-minute delay, you still have {remaining} minutes "
            f"to transfer at Chennai before your connecting train departs."
        )
        recommendation = "No action needed right now. Continue monitoring your arrival time."
        first_status = "On time at departure" if delay_minutes == 0 else f"Minor delay (+{delay_minutes} min)"
        second_status = "Safe connection"
    elif remaining >= MEDIUM_THRESHOLD_MIN:
        level = "MEDIUM"
        label = "MEDIUM RISK"
        headline = "Tight transfer window ahead"
        explanation = (
            f"With a {delay_minutes}-minute delay, only {remaining} minutes remain "
            f"to switch trains at Chennai. Any further delay could put your connection at risk."
        )
        recommendation = "Review alternative demo trains from Chennai to Bengaluru as a backup."
        first_status = "On time at departure" if delay_minutes == 0 else f"Delayed +{delay_minutes} min"
        second_status = "Tight connection"
    else:
        level = "HIGH"
        if missed:
            label = "HIGH RISK"
            headline = "Connection likely missed"
            explanation = (
                f"Your estimated arrival is {abs(remaining)} minutes after the connecting "
                f"train's scheduled departure at Chennai."
            )
            recommendation = "Switch to an alternative demo train from Chennai to Bengaluru."
            second_status = "Likely missed"
        else:
            label = "HIGH RISK"
            headline = "Very high chance of missing connection"
            explanation = (
                f"Your first train may reach Chennai with only {remaining} minutes left — "
                f"too tight for a reliable platform transfer."
            )
            recommendation = "Consider an alternative demo train from Chennai to Bengaluru."
            second_status = "At risk"
        first_status = f"Delayed +{delay_minutes} min"

    return ConnectionRisk(
        risk_level=level,
        original_buffer_minutes=original_buffer,
        delay_minutes=delay_minutes,
        remaining_buffer_minutes=remaining,
        connection_missed=missed,
        label=label,
        headline=headline,
        explanation=explanation,
        recommendation=recommendation,
        first_leg_status=first_status,
        second_leg_status=second_status,
        thresholds={
            "low_min_buffer": LOW_THRESHOLD_MIN,
            "medium_min_buffer": MEDIUM_THRESHOLD_MIN,
            "note": "Prototype thresholds, not official railway standards.",
        },
    )


def calculate_alternatives(
    estimated_arrival_min: int,
    provider: TrainStatusProvider,
) -> List[AlternativeTrain]:
    raw_alts = provider.get_alternatives()
    results: List[AlternativeTrain] = []
    first_feasible_marked = False

    for alt in raw_alts:
        wait = alt["departure_min"] - estimated_arrival_min
        duration = alt["arrival_min"] - alt["departure_min"]

        if wait < 0:
            feasibility = "MISSED"
            explanation = (
                f"Departs {abs(wait)} minutes before your estimated arrival in Chennai. "
                f"Not reachable under this delay scenario."
            )
            recommended = False
        elif wait < 15:
            feasibility = "TIGHT"
            explanation = (
                f"Leaves only {wait} minutes after your estimated Chennai arrival. "
                f"A later option offers a safer transfer margin."
            )
            recommended = False
        else:
            feasibility = "FEASIBLE"
            if not first_feasible_marked:
                recommended = True
                first_feasible_marked = True
                explanation = (
                    f"Earliest comfortable recovery option with a {format_duration(wait)} "
                    f"waiting buffer in Chennai."
                )
            else:
                recommended = False
                explanation = (
                    f"Extra buffer option with a {format_duration(wait)} waiting window "
                    f"if your first train faces further delay."
                )

        results.append(
            AlternativeTrain(
                id=alt["id"],
                option_label=alt["option_label"],
                train_name=alt["train_name"],
                train_number=alt["train_number"],
                origin=alt["origin"],
                destination=alt["destination"],
                departure=format_time_12h(alt["departure_min"]),
                departure_min=alt["departure_min"],
                arrival=format_time_12h(alt["arrival_min"]),
                arrival_min=alt["arrival_min"],
                duration_minutes=duration,
                waiting_time_minutes=wait,
                waiting_time_label=format_duration(wait),
                feasibility=feasibility,
                recommended=recommended,
                explanation=explanation,
                is_demo=True,
            )
        )

    return results


def build_journey_response(
    state: dict,
    provider: TrainStatusProvider | None = None,
) -> JourneyResponse:
    prov = provider or DemoTrainStatusProvider()
    delay = int(state["first_train_delay_min"])

    first_raw = prov.get_first_train()
    second_raw = prov.get_connecting_train()
    risk = calculate_risk(delay, second_raw["scheduled_departure_min"] - first_raw["scheduled_arrival_min"])

    est_arr_min = first_raw["scheduled_arrival_min"] + delay

    first_train = TrainLeg(
        id=first_raw["id"],
        train_number=first_raw["train_number"],
        train_name=first_raw["train_name"],
        origin=first_raw["origin"],
        destination=first_raw["destination"],
        scheduled_departure=format_time_12h(first_raw["scheduled_departure_min"]),
        scheduled_departure_min=first_raw["scheduled_departure_min"],
        scheduled_arrival=format_time_12h(first_raw["scheduled_arrival_min"]),
        scheduled_arrival_min=first_raw["scheduled_arrival_min"],
        estimated_arrival=format_time_12h(est_arr_min),
        estimated_arrival_min=est_arr_min,
        delay_minutes=delay,
        status=risk.first_leg_status,
        is_demo=True,
    )

    connecting_train = TrainLeg(
        id=second_raw["id"],
        train_number=second_raw["train_number"],
        train_name=second_raw["train_name"],
        origin=second_raw["origin"],
        destination=second_raw["destination"],
        scheduled_departure=format_time_12h(second_raw["scheduled_departure_min"]),
        scheduled_departure_min=second_raw["scheduled_departure_min"],
        scheduled_arrival=format_time_12h(second_raw["scheduled_arrival_min"]),
        scheduled_arrival_min=second_raw["scheduled_arrival_min"],
        estimated_arrival=format_time_12h(second_raw["scheduled_arrival_min"]),
        estimated_arrival_min=second_raw["scheduled_arrival_min"],
        delay_minutes=0,
        status=risk.second_leg_status,
        is_demo=True,
    )

    alternatives = calculate_alternatives(est_arr_min, prov)

    settings = UserSettings(
        passenger_name=state["passenger_name"],
        language=state["language"],
        notifications_enabled=state["notifications_enabled"],
        risk_alerts=state["risk_alerts"],
        delay_alerts=state["delay_alerts"],
        recovery_suggestions=state["recovery_suggestions"],
        demo_mode=state["demo_mode"],
    )

    return JourneyResponse(
        data_label=DATA_LABEL,
        is_demo=True,
        passenger_name=state["passenger_name"],
        stations=[StationInfo(**s) for s in prov.get_stations()],
        first_train=first_train,
        connecting_train=connecting_train,
        risk=risk,
        alternatives=alternatives,
        settings=settings,
        updated_at=state["updated_at"],
    )


def build_status_response(state: dict) -> JourneyStatusResponse:
    journey = build_journey_response(state)
    return JourneyStatusResponse(
        data_label=DATA_LABEL,
        delay_minutes=journey.risk.delay_minutes,
        first_train_estimated_arrival=journey.first_train.estimated_arrival,
        connecting_train_departure=journey.connecting_train.scheduled_departure,
        remaining_buffer_minutes=journey.risk.remaining_buffer_minutes,
        risk_level=journey.risk.risk_level,
        connection_missed=journey.risk.connection_missed,
        first_leg_status=journey.risk.first_leg_status,
        second_leg_status=journey.risk.second_leg_status,
        updated_at=journey.updated_at,
    )


def build_alternatives_response(state: dict) -> AlternativesResponse:
    journey = build_journey_response(state)
    if journey.risk.connection_missed:
        banner = "Your original connection is likely missed."
    elif journey.risk.risk_level == "HIGH":
        banner = "Your original connection is at high risk."
    elif journey.risk.risk_level == "MEDIUM":
        banner = "Your original connection is tight and at risk."
    else:
        banner = "Your original connection is currently comfortable."

    return AlternativesResponse(
        data_label=DATA_LABEL,
        delay_minutes=journey.risk.delay_minutes,
        original_connection_at_risk=journey.risk.risk_level != "LOW",
        connection_missed=journey.risk.connection_missed,
        banner_message=banner,
        alternatives=journey.alternatives,
    )
