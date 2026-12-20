"""Notification history, preferences, read tracking, and test alert endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.database import get_connection
from app.services.auth_service import get_current_user
from app.services.notification_service import (
    create_journey_notification,
    get_notification_preferences,
    get_provider_status,
    list_notifications,
    update_notification_preferences,
)

router = APIRouter(prefix="/api/v2/notifications", tags=["notifications"])


class NotificationPrefsPatch(BaseModel):
    sms_enabled: Optional[bool] = None
    in_app_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    whatsapp_consent: Optional[bool] = None
    delay_updates: Optional[bool] = None
    risk_alerts: Optional[bool] = None
    critical_warnings: Optional[bool] = None
    platform_changes: Optional[bool] = None
    cancellation_alerts: Optional[bool] = None
    missed_connection_alerts: Optional[bool] = None
    alternative_suggestions: Optional[bool] = None
    recovery_updates: Optional[bool] = None


class TestAlertPayload(BaseModel):
    event_type: str = "risk_increased"
    station: str = "Chennai"
    buffer_minutes: int = 10


@router.get("")
def get_notifications(user: dict = Depends(get_current_user)):
    return {
        "notifications": list_notifications(user["id"]),
        "preferences": get_notification_preferences(user["id"]),
        "provider_status": get_provider_status(),
    }


@router.patch("/preferences")
def patch_preferences(payload: NotificationPrefsPatch, user: dict = Depends(get_current_user)):
    updates = payload.model_dump(exclude_none=True)
    # Never enable SMS or WhatsApp for unverified guest prototype sessions
    if user.get("is_guest") or not user.get("is_verified"):
        updates["sms_enabled"] = False
        updates["whatsapp_enabled"] = False
        updates["whatsapp_consent"] = False
    prefs = update_notification_preferences(user["id"], updates)
    return {"preferences": prefs, "provider_status": get_provider_status()}


@router.post("/{notif_id}/read")
def mark_read(notif_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        conn.execute(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
            (notif_id, user["id"]),
        )
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


@router.post("/read-all")
def mark_all_read(user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user["id"],))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


@router.post("/test")
def send_test_alert(payload: TestAlertPayload, user: dict = Depends(get_current_user)):
    import time

    items = create_journey_notification(
        user=user,
        journey_id=None,
        event_type=payload.event_type,
        severity="warning",
        dedupe_key=f"test-{int(time.time() * 1000)}",
        params={
            "train": "12636",
            "delay": 40,
            "eta": "8:40 PM",
            "buffer": payload.buffer_minutes,
            "station": payload.station,
            "risk": "MEDIUM RISK",
            "alt_name": "Demo Express 1",
            "alt_time": "9:30 PM",
        },
    )
    return {"created": items, "provider_status": get_provider_status()}
