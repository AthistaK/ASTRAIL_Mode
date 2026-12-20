"""Authenticated user profile, language, onboarding & accessibility endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.database import get_connection, now_iso
from app.services.auth_service import get_current_user, serialize_user

router = APIRouter(prefix="/api/v2/profile", tags=["profile"])


class ProfilePatch(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    preferred_language: Optional[str] = None
    onboarding_completed: Optional[bool] = None
    tutorial_completed: Optional[bool] = None
    accessibility_large_text: Optional[bool] = None
    accessibility_high_contrast: Optional[bool] = None
    accessibility_voice_alerts: Optional[bool] = None


@router.get("")
def get_profile(user: dict = Depends(get_current_user)):
    return {"user": user}


@router.patch("")
def update_profile(payload: ProfilePatch, user: dict = Depends(get_current_user)):
    fields = {}
    if payload.full_name is not None:
        fields["full_name"] = payload.full_name.strip()[:40]
    if payload.preferred_language in ("en", "ta", "hi", "te"):
        fields["preferred_language"] = payload.preferred_language
    if payload.onboarding_completed is not None:
        fields["onboarding_completed"] = int(payload.onboarding_completed)
    if payload.tutorial_completed is not None:
        fields["tutorial_completed"] = int(payload.tutorial_completed)
    if payload.accessibility_large_text is not None:
        fields["accessibility_large_text"] = int(payload.accessibility_large_text)
    if payload.accessibility_high_contrast is not None:
        fields["accessibility_high_contrast"] = int(payload.accessibility_high_contrast)
    if payload.accessibility_voice_alerts is not None:
        fields["accessibility_voice_alerts"] = int(payload.accessibility_voice_alerts)

    if fields:
        fields["updated_at"] = now_iso()
        sql_parts = [f"{k} = ?" for k in fields]
        vals = list(fields.values()) + [user["id"]]
        conn = get_connection()
        try:
            conn.execute(f"UPDATE users SET {', '.join(sql_parts)} WHERE id = ?", tuple(vals))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
            return {"user": serialize_user(dict(row))}
        finally:
            conn.close()

    return {"user": user}
