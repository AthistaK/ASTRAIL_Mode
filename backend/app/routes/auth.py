"""Authentication routes for Indian mobile number (+91) OTP verification."""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from app.config import settings
from app.services.auth_service import (
    _extract_bearer,
    create_guest_session,
    create_otp_challenge,
    get_current_user,
    mask_phone,
    normalize_indian_phone,
    revoke_session,
    user_exists_by_phone,
    verify_otp_and_create_session,
)
from app.services.notification_service import dispatch_otp_sms, get_provider_status

logger = logging.getLogger("fog_mode.auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])


class RequestOtpPayload(BaseModel):
    phone: str = Field(..., min_length=10, max_length=20)
    purpose: str = Field(default="login")
    language: str = Field(default="en")


class VerifyOtpPayload(BaseModel):
    phone: str = Field(..., min_length=10, max_length=20)
    otp: str = Field(..., min_length=6, max_length=6)
    full_name: Optional[str] = Field(default=None, max_length=40)
    preferred_language: str = Field(default="en")


@router.post("/request-otp")
def request_otp(payload: RequestOtpPayload):
    try:
        phone_e164 = normalize_indian_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    purpose = payload.purpose if payload.purpose in ("signup", "login") else "login"

    try:
        exists = user_exists_by_phone(phone_e164)
        if purpose == "signup" and exists:
            raise HTTPException(
                status_code=409,
                detail="This mobile number is already registered. Please log in.",
            )
        if purpose == "login" and not exists:
            raise HTTPException(
                status_code=404,
                detail="No account found for this mobile number. Please switch to Get Started to register.",
            )

        otp, expires_in, cooldown = create_otp_challenge(phone_e164, purpose=purpose)
        dispatch = dispatch_otp_sms(phone_e164, otp, language=payload.language)
        provider_status = get_provider_status()

        # If a live SMS provider is configured and explicitly failed, report honestly
        if provider_status["sms_live"] and dispatch["delivery_status"] == "failed":
            logger.error("SMS OTP dispatch failed for %s: %s", mask_phone(phone_e164), dispatch.get("error_detail"))
            raise HTTPException(
                status_code=502,
                detail="Unable to send OTP. Please try again.",
            )

        expose_dev_otp = bool(settings.DEV_EXPOSE_OTP and not settings.IS_PRODUCTION and not provider_status["sms_live"])

        response = {
            "ok": True,
            "phone_e164": phone_e164,
            "phone_masked": mask_phone(phone_e164),
            "expires_in_seconds": expires_in,
            "resend_cooldown_seconds": cooldown,
            "delivery_status": dispatch["delivery_status"],
            "sms_provider": provider_status["sms_provider"],
            "sms_live": provider_status["sms_live"],
            "message": (
                "OTP sent to your mobile number."
                if dispatch["delivery_status"] == "sent"
                else (
                    "Development mode: Real SMS delivery is NOT configured. Use the dev OTP shown below to test verification."
                    if expose_dev_otp
                    else "SMS delivery unavailable. Configure an SMS provider to receive real OTPs."
                )
            ),
        }

        # NEVER expose OTP in production mode or when live SMS provider is active
        if expose_dev_otp:
            response["dev_otp"] = otp

        return response
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected error during request-otp for %s", mask_phone(phone_e164))
        raise HTTPException(status_code=500, detail="Unable to send OTP. Please try again.")


@router.post("/verify-otp")
def verify_otp(payload: VerifyOtpPayload):
    try:
        phone_e164 = normalize_indian_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    try:
        token, user, is_new_user = verify_otp_and_create_session(
            phone_e164=phone_e164,
            otp_code=payload.otp,
            full_name=payload.full_name,
            preferred_language=payload.preferred_language,
        )
        return {
            "ok": True,
            "access_token": token,
            "token_type": "bearer",
            "is_new_user": is_new_user,
            "user": user,
        }
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected error during verify-otp for %s", mask_phone(phone_e164))
        raise HTTPException(status_code=500, detail="Something went wrong. Please try again.")


class GuestEntryPayload(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=40)
    phone: str = Field(..., min_length=10, max_length=20)
    preferred_language: str = Field(default="en")


@router.post("/guest-entry")
def guest_entry(payload: GuestEntryPayload):
    """Simplified prototype entry flow (Name + Mobile -> Isolated Guest Session).

    Disabled automatically in production unless explicitly enabled via env var.
    Never accesses existing verified accounts or sends SMS/WhatsApp alerts.
    """
    if not settings.PROTOTYPE_GUEST_ENTRY_ENABLED:
        raise HTTPException(
            status_code=403,
            detail="Guest entry is disabled in production. Please sign in with OTP verification.",
        )

    cleaned_name = payload.full_name.strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="Please enter your name.")

    try:
        phone_e164 = normalize_indian_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    try:
        token, user = create_guest_session(
            full_name=cleaned_name,
            phone_e164=phone_e164,
            preferred_language=payload.preferred_language,
        )
        return {
            "ok": True,
            "access_token": token,
            "token_type": "bearer",
            "is_guest": True,
            "user": user,
        }
    except Exception:
        logger.exception("Unexpected error during guest-entry")
        raise HTTPException(status_code=500, detail="Unable to start your session. Please try again.")


@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    return {"user": user}


@router.post("/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    token = _extract_bearer(authorization)
    if token:
        revoke_session(token)
    return {"ok": True}
