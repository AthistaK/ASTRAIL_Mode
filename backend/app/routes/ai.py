"""ASTRAIL AI chatbot API endpoint."""

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.routes.journeys_v2 import _build_demo_journey_payload, _load_journey_with_legs
from app.services.ai_assistant import SUGGESTIONS, answer_journey_question
from app.services.auth_service import get_current_user_optional

router = APIRouter(prefix="/api/v2/ai", tags=["ai"])


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=600)
    journey_id: Optional[int] = None
    language: str = Field(default="en")
    # Optional client-side journey snapshot when using demo mode with slider adjustments
    journey_snapshot: Optional[Dict[str, Any]] = None


@router.get("/suggestions")
def get_suggestions(language: str = "en"):
    lang = language if language in SUGGESTIONS else "en"
    return {"language": lang, "suggestions": SUGGESTIONS[lang]}


@router.post("/chat")
def chat_with_fog_ai(
    payload: ChatRequest,
    user: Optional[dict] = Depends(get_current_user_optional),
):
    summary: Dict[str, Any]
    if payload.journey_id and user is not None:
        summary = _load_journey_with_legs(payload.journey_id, user["id"])
    elif payload.journey_snapshot:
        # Sanitize snapshot to guarantee no PNR/phone enters AI context
        safe_legs = [
            {
                "origin": str(l.get("origin", "")),
                "destination": str(l.get("destination", "")),
                "train_number": str(l.get("train_number", "")),
                "train_name": str(l.get("train_name", "")),
                "delay_minutes": int(l.get("delay_minutes", 0)),
                "is_cancelled": bool(l.get("is_cancelled", False)),
            }
            for l in (payload.journey_snapshot.get("legs") or [])
        ]
        summary = {
            "title": str(payload.journey_snapshot.get("title", "Selected Journey")),
            "data_source": str(payload.journey_snapshot.get("data_source", "SIMULATED_DEMO")),
            "is_demo": bool(payload.journey_snapshot.get("is_demo", True)),
            "legs": safe_legs,
            "primary_connection": payload.journey_snapshot.get("primary_connection"),
            "alternatives": payload.journey_snapshot.get("alternatives") or [],
        }
    else:
        summary = _build_demo_journey_payload()

    lang = payload.language or (user.get("preferred_language") if user else "en")
    return answer_journey_question(payload.message, summary, preferred_language=lang)
