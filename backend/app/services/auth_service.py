"""Mobile-number (+91) OTP authentication and opaque session service."""

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
from typing import Any, Dict, Optional, Tuple

from fastapi import Header, HTTPException, status

from app.config import settings
from app.database import get_connection, now_iso

INDIAN_MOBILE_RE = re.compile(r"^\+91[6-9]\d{9}$")


def normalize_indian_phone(raw: str) -> str:
    """Normalize input into +91XXXXXXXXXX or raise ValueError."""
    cleaned = re.sub(r"[\s\-()]", "", raw.strip())
    if cleaned.startswith("0091"):
        cleaned = "+91" + cleaned[4:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        cleaned = "+" + cleaned
    elif re.fullmatch(r"[6-9]\d{9}", cleaned):
        cleaned = "+91" + cleaned
    elif cleaned.startswith("0") and re.fullmatch(r"0[6-9]\d{9}", cleaned):
        cleaned = "+91" + cleaned[1:]

    if not INDIAN_MOBILE_RE.match(cleaned):
        raise ValueError("Please enter a valid 10-digit Indian mobile number (+91).")
    return cleaned


def mask_phone(phone_e164: str) -> str:
    if len(phone_e164) >= 13:
        return f"{phone_e164[:3]} ••••• {phone_e164[-4:]}"
    return "••••"


def _hash_otp(phone_e164: str, otp: str) -> str:
    msg = f"{phone_e164}:{otp}".encode("utf-8")
    return hmac.new(settings.OTP_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def user_exists_by_phone(phone_e164: str) -> bool:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id FROM users WHERE phone_e164 = ? AND is_verified = 1 LIMIT 1",
            (phone_e164,),
        ).fetchone()
        return row is not None
    finally:
        conn.close()


def _parse_iso(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def create_otp_challenge(phone_e164: str, purpose: str = "login") -> Tuple[str, int, int]:
    """Generate a rate-limited, hashed OTP challenge.

    Returns (plain_otp_for_sms_dispatch_only, expires_in_seconds, cooldown_seconds).
    """
    now = datetime.now(timezone.utc)
    window_start = (now - timedelta(seconds=settings.OTP_RATE_WINDOW_SECONDS)).isoformat()

    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT created_at FROM otp_challenges
            WHERE phone_e164 = ? AND created_at >= ?
            ORDER BY id DESC
            """,
            (phone_e164, window_start),
        ).fetchall()

        if len(rows) >= settings.OTP_MAX_REQUESTS_PER_WINDOW:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many OTP requests. Please wait 15 minutes before trying again.",
            )

        if rows:
            last_created = _parse_iso(rows[0]["created_at"])
            elapsed = (now - last_created).total_seconds()
            if elapsed < settings.OTP_RESEND_COOLDOWN_SECONDS:
                wait = int(settings.OTP_RESEND_COOLDOWN_SECONDS - elapsed) + 1
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Please wait {wait} seconds before requesting another OTP.",
                )

        # Invalidate any older unconsumed OTPs for this phone
        conn.execute(
            "UPDATE otp_challenges SET consumed = 1 WHERE phone_e164 = ? AND consumed = 0",
            (phone_e164,),
        )

        otp = f"{secrets.randbelow(1_000_000):06d}"
        otp_hash = _hash_otp(phone_e164, otp)
        expires_at = (now + timedelta(seconds=settings.OTP_EXPIRE_SECONDS)).isoformat()

        conn.execute(
            """
            INSERT INTO otp_challenges (phone_e164, otp_hash, purpose, expires_at, attempts, max_attempts, consumed, created_at)
            VALUES (?, ?, ?, ?, 0, ?, 0, ?)
            """,
            (
                phone_e164,
                otp_hash,
                purpose,
                expires_at,
                settings.OTP_MAX_ATTEMPTS,
                now.isoformat(),
            ),
        )
        conn.commit()
        return otp, settings.OTP_EXPIRE_SECONDS, settings.OTP_RESEND_COOLDOWN_SECONDS
    finally:
        conn.close()


def verify_otp_and_create_session(
    phone_e164: str,
    otp_code: str,
    full_name: Optional[str] = None,
    preferred_language: str = "en",
) -> Tuple[str, Dict[str, Any], bool]:
    """Verify OTP against stored HMAC hash, upsert user, issue opaque bearer token.

    Returns (session_token, user_dict, is_new_user).
    """
    cleaned_otp = otp_code.strip()
    if not re.fullmatch(r"\d{6}", cleaned_otp):
        raise HTTPException(status_code=400, detail="OTP must be a 6-digit number.")

    now = datetime.now(timezone.utc)
    conn = get_connection()
    try:
        challenge = conn.execute(
            """
            SELECT * FROM otp_challenges
            WHERE phone_e164 = ? AND consumed = 0
            ORDER BY id DESC LIMIT 1
            """,
            (phone_e164,),
        ).fetchone()

        if challenge is None:
            raise HTTPException(
                status_code=400,
                detail="No active OTP found. Please request a new OTP.",
            )

        if int(challenge["attempts"]) >= int(challenge["max_attempts"]):
            conn.execute("UPDATE otp_challenges SET consumed = 1 WHERE id = ?", (challenge["id"],))
            conn.commit()
            raise HTTPException(
                status_code=429,
                detail="Maximum verification attempts exceeded. Request a new OTP.",
            )

        if now > _parse_iso(challenge["expires_at"]):
            conn.execute("UPDATE otp_challenges SET consumed = 1 WHERE id = ?", (challenge["id"],))
            conn.commit()
            raise HTTPException(
                status_code=400,
                detail="The OTP has expired. Request a new one.",
            )

        expected_hash = _hash_otp(phone_e164, cleaned_otp)
        if not hmac.compare_digest(expected_hash, challenge["otp_hash"]):
            new_attempts = int(challenge["attempts"]) + 1
            conn.execute(
                "UPDATE otp_challenges SET attempts = ? WHERE id = ?",
                (new_attempts, challenge["id"]),
            )
            conn.commit()
            left = max(0, int(challenge["max_attempts"]) - new_attempts)
            raise HTTPException(
                status_code=400,
                detail=f"Invalid OTP. {left} attempt{'s' if left != 1 else ''} remaining.",
            )

        # Mark OTP consumed
        conn.execute("UPDATE otp_challenges SET consumed = 1 WHERE id = ?", (challenge["id"],))

        # Upsert user
        existing = conn.execute(
            "SELECT * FROM users WHERE phone_e164 = ?", (phone_e164,)
        ).fetchone()
        is_new_user = existing is None
        ts = now_iso()

        if existing is None:
            safe_name = (full_name or "Traveller").strip()[:40] or "Traveller"
            safe_lang = preferred_language if preferred_language in ("en", "ta", "hi", "te") else "en"
            cur = conn.execute(
                """
                INSERT INTO users (
                    phone_e164, full_name, preferred_language,
                    onboarding_completed, is_verified, created_at, updated_at
                ) VALUES (?, ?, ?, 0, 1, ?, ?)
                """,
                (phone_e164, safe_name, safe_lang, ts, ts),
            )
            user_id = int(cur.lastrowid)
            conn.execute(
                """
                INSERT OR IGNORE INTO notification_preferences (user_id, updated_at)
                VALUES (?, ?)
                """,
                (user_id, ts),
            )
        else:
            user_id = int(existing["id"])
            if full_name and full_name.strip():
                conn.execute(
                    "UPDATE users SET full_name = ?, is_verified = 1, updated_at = ? WHERE id = ?",
                    (full_name.strip()[:40], ts, user_id),
                )
            else:
                conn.execute(
                    "UPDATE users SET is_verified = 1, updated_at = ? WHERE id = ?",
                    (ts, user_id),
                )

        # Create secure session token
        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_token(raw_token)
        expires_at = (now + timedelta(days=settings.SESSION_EXPIRE_DAYS)).isoformat()
        conn.execute(
            """
            INSERT INTO sessions (user_id, token_hash, expires_at, revoked, created_at)
            VALUES (?, ?, ?, 0, ?)
            """,
            (user_id, token_hash, expires_at, ts),
        )
        conn.commit()

        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return raw_token, serialize_user(dict(user_row)), is_new_user
    finally:
        conn.close()


def serialize_user(row: Dict[str, Any]) -> Dict[str, Any]:
    is_guest = bool(row.get("is_guest", 0))
    phone_masked = row.get("contact_phone_masked") or (
        "Guest (unverified)" if is_guest else mask_phone(row["phone_e164"])
    )
    return {
        "id": int(row["id"]),
        "phone_e164": "" if is_guest else row["phone_e164"],
        "phone_masked": phone_masked,
        "full_name": row["full_name"],
        "preferred_language": row["preferred_language"],
        "onboarding_completed": bool(row["onboarding_completed"]),
        "tutorial_completed": bool(row.get("tutorial_completed", 0)),
        "accessibility_large_text": bool(row["accessibility_large_text"]),
        "accessibility_high_contrast": bool(row["accessibility_high_contrast"]),
        "accessibility_voice_alerts": bool(row["accessibility_voice_alerts"]),
        "is_verified": bool(row["is_verified"]) and not is_guest,
        "is_guest": is_guest,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def create_guest_session(
    full_name: str,
    phone_e164: str,
    preferred_language: str = "en",
) -> Tuple[str, Dict[str, Any]]:
    """Create a strictly isolated, unverified prototype guest session.

    Security guarantees:
    - Uses a unique synthetic `phone_e164` (`guest:<uuid>`) so it NEVER matches,
      exposes, or mutates any existing verified passenger account.
    - Stores only a masked contact string for UI display; never stores/uses the
      unverified mobile number for SMS or WhatsApp dispatch.
    """
    safe_name = full_name.strip()[:40] or "Passenger"
    safe_lang = preferred_language if preferred_language in ("en", "ta", "hi", "te") else "en"
    synthetic_id = f"guest:{secrets.token_hex(12)}"
    masked = f"{mask_phone(phone_e164)} (unverified)"
    ts = now_iso()
    now = datetime.now(timezone.utc)

    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO users (
                phone_e164, full_name, preferred_language,
                onboarding_completed, tutorial_completed, is_verified,
                is_guest, contact_phone_masked, created_at, updated_at
            ) VALUES (?, ?, ?, 1, 0, 0, 1, ?, ?, ?)
            """,
            (synthetic_id, safe_name, safe_lang, masked, ts, ts),
        )
        user_id = int(cur.lastrowid)

        # Guest sessions have SMS & WhatsApp disabled by default
        conn.execute(
            """
            INSERT OR IGNORE INTO notification_preferences (
                user_id, sms_enabled, in_app_enabled, whatsapp_enabled, whatsapp_consent, updated_at
            ) VALUES (?, 0, 1, 0, 0, ?)
            """,
            (user_id, ts),
        )

        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_token(raw_token)
        expires_at = (now + timedelta(days=2)).isoformat()
        conn.execute(
            """
            INSERT INTO sessions (user_id, token_hash, expires_at, revoked, created_at)
            VALUES (?, ?, ?, 0, ?)
            """,
            (user_id, token_hash, expires_at, ts),
        )
        conn.commit()
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return raw_token, serialize_user(dict(user_row))
    finally:
        conn.close()


def _extract_bearer(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
        return parts[1].strip()
    return None


def get_user_by_token(raw_token: str) -> Optional[Dict[str, Any]]:
    token_hash = _hash_token(raw_token)
    now = datetime.now(timezone.utc)
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT u.*, s.expires_at AS session_expires_at, s.revoked AS session_revoked
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()
        if row is None or int(row["session_revoked"]) == 1:
            return None
        if now > _parse_iso(row["session_expires_at"]):
            return None
        return serialize_user(dict(row))
    finally:
        conn.close()


def revoke_session(raw_token: str) -> None:
    token_hash = _hash_token(raw_token)
    conn = get_connection()
    try:
        conn.execute("UPDATE sessions SET revoked = 1 WHERE token_hash = ?", (token_hash,))
        conn.commit()
    finally:
        conn.close()


def get_current_user_optional(authorization: Optional[str] = Header(default=None)) -> Optional[Dict[str, Any]]:
    token = _extract_bearer(authorization)
    if not token:
        return None
    return get_user_by_token(token)


def get_current_user(authorization: Optional[str] = Header(default=None)) -> Dict[str, Any]:
    token = _extract_bearer(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    user = get_user_by_token(token)
    if user is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid. Please sign in again.")
    return user
