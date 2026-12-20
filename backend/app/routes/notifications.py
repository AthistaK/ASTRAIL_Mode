"""Notification history, preferences, read tracking, and test alert endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.database import get_connection
from app.services.auth_service import get_current_user
from app.services.dynamodb_service import OwnershipError, dynamodb_service
from app.services.notification_service import (
    create_journey_notification,
    get_notification_preferences,
    get_provider_status,
    list_notifications,
    update_notification_preferences,
)
from app.services.sns_notification_service import sns_notification_service

router = APIRouter(prefix="/api/v2/notifications", tags=["notifications"])


class NotificationPrefsPatch(BaseModel):
    sms_enabled: Optional[bool] = None
    in_app_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    whatsapp_consent: Optional[bool] = None
    email_alerts_enabled: Optional[bool] = None
    sns_sms_enabled: Optional[bool] = None
    delay_updates: Optional[bool] = None
    risk_alerts: Optional[bool] = None
    critical_warnings: Optional[bool] = None
    platform_changes: Optional[bool] = None
    cancellation_alerts: Optional[bool] = None
    missed_connection_alerts: Optional[bool] = None
    alternative_suggestions: Optional[bool] = None
    recovery_updates: Optional[bool] = None


class SnsSubscribeEmailPayload(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)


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
    # Never enable SMS, SNS SMS, or WhatsApp for unverified guest prototype sessions
    if user.get("is_guest") or not user.get("is_verified"):
        updates["sms_enabled"] = False
        updates["sns_sms_enabled"] = False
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


@router.post("/sns/subscribe-email")
def subscribe_email_alerts(payload: SnsSubscribeEmailPayload, user: dict = Depends(get_current_user)):
    if user.get("is_guest") or not user.get("is_verified"):
        raise HTTPException(
            status_code=403,
            detail="Verified account required before subscribing an email to AWS SNS alerts.",
        )

    res = sns_notification_service.subscribe_email(payload.email)
    if res.get("error") and res.get("status") != "error":
        raise HTTPException(status_code=400, detail=res["error"])

    sub_status = res.get("status", "PendingConfirmation")
    prefs = update_notification_preferences(
        user["id"],
        {
            "email_address": payload.email.strip(),
            "email_alerts_enabled": True,
            "sns_subscription_status": sub_status,
        },
    )
    return {
        "ok": bool(res.get("ok")),
        "subscription_status": sub_status,
        "confirmation_required": True,
        "note": res.get("note"),
        "preferences": prefs,
    }


@router.get("/aws-history")
def get_aws_alert_history(
    journey_id: Optional[str] = Query(default=None),
    user: dict = Depends(get_current_user),
):
    uid = str(user["id"])
    try:
        if journey_id:
            ddb_res = dynamodb_service.query_alert_records(journey_id, passenger_id=uid)
        else:
            ddb_res = dynamodb_service.query_alerts_by_passenger(uid)
    except OwnershipError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    if ddb_res.get("ok"):
        return {
            "source": "dynamodb",
            "alerts": ddb_res.get("items", []),
            "preferences": get_notification_preferences(user["id"]),
        }

    return {
        "source": "sqlite_fallback",
        "alerts": list_notifications(user["id"]),
        "preferences": get_notification_preferences(user["id"]),
        "note": ddb_res.get("reason", "Running on local SQLite fallback."),
    }
