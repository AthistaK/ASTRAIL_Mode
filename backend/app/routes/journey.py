"""REST endpoints for FOG MODE – Smart Train Connection Assistant."""

from fastapi import APIRouter

from app.database import fetch_state, reset_journey_state, update_delay, update_settings
from app.models import (
    AlternativesResponse,
    ConnectionRisk,
    JourneyResponse,
    JourneyStatusResponse,
    SettingsUpdate,
    SimulateDelayRequest,
    UserSettings,
)
from app.services.journey_service import (
    build_alternatives_response,
    build_journey_response,
    build_status_response,
    calculate_risk,
)

router = APIRouter(prefix="/api", tags=["journey"])


@router.get("/journey", response_model=JourneyResponse)
def get_journey() -> JourneyResponse:
    return build_journey_response(fetch_state())


@router.get("/journey/status", response_model=JourneyStatusResponse)
def get_journey_status() -> JourneyStatusResponse:
    return build_status_response(fetch_state())


@router.get("/journey/risk", response_model=ConnectionRisk)
def get_journey_risk() -> ConnectionRisk:
    state = fetch_state()
    return calculate_risk(state["first_train_delay_min"])


@router.get("/journey/alternatives", response_model=AlternativesResponse)
def get_journey_alternatives() -> AlternativesResponse:
    return build_alternatives_response(fetch_state())


@router.post("/journey/simulate", response_model=JourneyResponse)
def simulate_delay(payload: SimulateDelayRequest) -> JourneyResponse:
    current = fetch_state()
    if payload.delay_minutes is not None:
        new_delay = payload.delay_minutes
    elif payload.increment is not None:
        new_delay = min(120, current["first_train_delay_min"] + payload.increment)
    else:
        # Default quick simulation bumps delay by +15 minutes (wraps gently if already high)
        new_delay = (
            min(120, current["first_train_delay_min"] + 15)
            if current["first_train_delay_min"] < 120
            else 40
        )

    risk = calculate_risk(new_delay)
    updated = update_delay(
        delay_minutes=new_delay,
        risk_level=risk.risk_level,
        remaining_buffer=risk.remaining_buffer_minutes,
        event_type="simulate",
    )
    return build_journey_response(updated)


@router.post("/journey/reset", response_model=JourneyResponse)
def reset_journey() -> JourneyResponse:
    state = reset_journey_state()
    return build_journey_response(state)


@router.get("/settings", response_model=UserSettings)
def get_settings() -> UserSettings:
    state = fetch_state()
    return UserSettings(
        passenger_name=state["passenger_name"],
        language=state["language"],
        notifications_enabled=state["notifications_enabled"],
        risk_alerts=state["risk_alerts"],
        delay_alerts=state["delay_alerts"],
        recovery_suggestions=state["recovery_suggestions"],
        demo_mode=state["demo_mode"],
    )


@router.patch("/settings", response_model=JourneyResponse)
def patch_settings(payload: SettingsUpdate) -> JourneyResponse:
    state = update_settings(payload.model_dump(exclude_none=True))
    return build_journey_response(state)
