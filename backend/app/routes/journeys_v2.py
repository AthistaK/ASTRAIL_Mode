"""FOG MODE 2.0 routes: OCR ticket upload, multi-stop journeys, sharing, contacts."""

import secrets
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.database import get_connection, log_ticket_extraction, now_iso
from app.services.auth_service import (
    get_current_user,
    get_current_user_optional,
    normalize_indian_phone,
)
from app.services.demo_data import CONNECTING_TRAIN_BASE, FIRST_TRAIN_BASE
from app.services.journey_service import format_time_12h
from app.services.notification_service import create_journey_notification, get_provider_status
from app.services.ocr_service import (
    get_ocr_engine_status,
    mask_pnr,
    parse_multi_ticket_text,
    process_ticket_file_bytes,
)
from app.services.provider_base import get_railway_provider_status
from app.services.risk_engine import (
    evaluate_full_journey,
    parse_time_to_min,
    validate_multi_leg_continuity,
)

router = APIRouter(prefix="/api/v2", tags=["v2-journeys"])


class TextParseRequest(BaseModel):
    raw_text: str = Field(..., min_length=1, max_length=4000)


class LegInput(BaseModel):
    pnr_number: Optional[str] = Field(default=None, max_length=20)
    train_number: str = Field(..., min_length=1, max_length=16)
    train_name: str = Field(default="Express Train", max_length=80)
    origin: str = Field(..., min_length=2, max_length=60)
    destination: str = Field(..., min_length=2, max_length=60)
    boarding_station: Optional[str] = Field(default=None, max_length=60)
    journey_date: Optional[str] = Field(default=None, max_length=32)
    scheduled_departure: str = Field(..., min_length=3, max_length=16)
    scheduled_arrival: str = Field(..., min_length=3, max_length=16)
    delay_minutes: int = Field(default=0, ge=0, le=360)
    is_cancelled: bool = False
    platform: Optional[str] = Field(default=None, max_length=12)
    platform_verified: bool = False
    transfer_min_required: int = Field(default=15, ge=5, le=90)
    boarding_cutoff_min: int = Field(default=5, ge=0, le=30)
    extraction_source: str = Field(default="manual", max_length=24)


class CreateJourneyPayload(BaseModel):
    title: Optional[str] = Field(default=None, max_length=120)
    is_demo: bool = False
    data_source: str = Field(default="USER_ENTERED")
    legs: List[LegInput] = Field(..., min_length=1, max_length=6)


class SimulateLegUpdate(BaseModel):
    leg_id: int
    delay_minutes: int = Field(..., ge=0, le=360)
    is_cancelled: bool = False
    transfer_min_required: Optional[int] = Field(default=None, ge=5, le=90)
    platform: Optional[str] = Field(default=None, max_length=12)
    platform_verified: Optional[bool] = None


class ShareTogglePayload(BaseModel):
    enabled: bool
    consent_confirmed: bool = False


class TrustedContactPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    relationship: str = Field(default="Family", max_length=30)
    phone: str = Field(..., min_length=10, max_length=20)
    consent_given: bool = True


def _load_journey_with_legs(journey_id: int, user_id: Optional[int] = None) -> Dict[str, Any]:
    conn = get_connection()
    try:
        j_row = conn.execute("SELECT * FROM journeys WHERE id = ?", (journey_id,)).fetchone()
        if j_row is None:
            raise HTTPException(status_code=404, detail="Journey not found.")
        if j_row["user_id"] is not None and user_id is not None and int(j_row["user_id"]) != int(user_id):
            raise HTTPException(status_code=403, detail="Unauthorized access to this journey.")
        if j_row["user_id"] is not None and user_id is None:
            raise HTTPException(status_code=401, detail="Authentication required.")

        leg_rows = conn.execute(
            "SELECT * FROM journey_legs WHERE journey_id = ? ORDER BY leg_order ASC",
            (journey_id,),
        ).fetchall()
        return evaluate_full_journey(dict(j_row), [dict(l) for l in leg_rows])
    finally:
        conn.close()


def _build_demo_journey_payload() -> Dict[str, Any]:
    """Return canonical Madurai -> Chennai -> Bengaluru demo journey without requiring auth."""
    now = now_iso()
    j_row = {
        "id": 0,
        "user_id": None,
        "title": "Madurai → Chennai → Bengaluru (Demo)",
        "is_demo": 1,
        "is_active": 1,
        "data_source": "SIMULATED_DEMO",
        "share_enabled": 0,
        "share_token": None,
        "updated_at": now,
    }
    legs = [
        {
            "id": 1,
            "journey_id": 0,
            "leg_order": 1,
            "pnr_number": None,
            "train_number": FIRST_TRAIN_BASE["train_number"],
            "train_name": FIRST_TRAIN_BASE["train_name"],
            "origin": FIRST_TRAIN_BASE["origin"],
            "destination": FIRST_TRAIN_BASE["destination"],
            "boarding_station": FIRST_TRAIN_BASE["origin"],
            "journey_date": "Demo Day",
            "scheduled_departure": format_time_12h(FIRST_TRAIN_BASE["scheduled_departure_min"]),
            "scheduled_arrival": format_time_12h(FIRST_TRAIN_BASE["scheduled_arrival_min"]),
            "departure_min": FIRST_TRAIN_BASE["scheduled_departure_min"],
            "arrival_min": FIRST_TRAIN_BASE["scheduled_arrival_min"],
            "delay_minutes": 40,
            "is_cancelled": 0,
            "platform": None,
            "platform_verified": 0,
            "transfer_min_required": 15,
            "boarding_cutoff_min": 5,
            "extraction_source": "demo",
            "confidence_note": "Simulated prototype schedule.",
            "created_at": now,
        },
        {
            "id": 2,
            "journey_id": 0,
            "leg_order": 2,
            "pnr_number": None,
            "train_number": CONNECTING_TRAIN_BASE["train_number"],
            "train_name": CONNECTING_TRAIN_BASE["train_name"],
            "origin": CONNECTING_TRAIN_BASE["origin"],
            "destination": CONNECTING_TRAIN_BASE["destination"],
            "boarding_station": CONNECTING_TRAIN_BASE["origin"],
            "journey_date": "Demo Day",
            "scheduled_departure": format_time_12h(CONNECTING_TRAIN_BASE["scheduled_departure_min"]),
            "scheduled_arrival": format_time_12h(CONNECTING_TRAIN_BASE["scheduled_arrival_min"]),
            "departure_min": CONNECTING_TRAIN_BASE["scheduled_departure_min"],
            "arrival_min": CONNECTING_TRAIN_BASE["scheduled_arrival_min"],
            "delay_minutes": 0,
            "is_cancelled": 0,
            "platform": None,
            "platform_verified": 0,
            "transfer_min_required": 15,
            "boarding_cutoff_min": 5,
            "extraction_source": "demo",
            "confidence_note": "Simulated prototype schedule.",
            "created_at": now,
        },
    ]
    return evaluate_full_journey(j_row, legs)


@router.get("/provider-status")
def provider_status():
    return {
        "railway": get_railway_provider_status(),
        "notifications": get_provider_status(),
        "ocr": get_ocr_engine_status(),
    }


@router.post("/tickets/ocr")
async def upload_ticket_ocr(
    file: UploadFile = File(...),
    user: Optional[dict] = Depends(get_current_user_optional),
):
    content_type = file.content_type or "application/octet-stream"
    filename = file.filename or ""
    raw_bytes = await file.read()
    try:
        result = process_ticket_file_bytes(raw_bytes, content_type, filename=filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Store metadata only with PNR masked (original_image_retained = 0)
    masked_extracted = {
        **result["extracted"],
        "pnr_number": mask_pnr(result["extracted"].get("pnr_number")) or None,
    }
    extraction_id = log_ticket_extraction(
        user_id=user["id"] if user else None,
        file_type=content_type,
        file_size_bytes=len(raw_bytes),
        ocr_engine=result["ocr_engine"],
        ocr_status=result["ocr_status"],
        extracted=masked_extracted,
        missing_fields=result["missing_fields"],
    )
    result["extraction_id"] = extraction_id
    return result


@router.post("/tickets/parse-text")
def parse_ticket_sms(
    payload: TextParseRequest,
    user: Optional[dict] = Depends(get_current_user_optional),
):
    parsed_legs = parse_multi_ticket_text(payload.raw_text)
    primary = parsed_legs[0]
    masked_extracted = {
        **primary["extracted"],
        "pnr_number": mask_pnr(primary["extracted"].get("pnr_number")) or None,
    }
    extraction_id = log_ticket_extraction(
        user_id=user["id"] if user else None,
        file_type="text/plain",
        file_size_bytes=len(payload.raw_text.encode("utf-8")),
        ocr_engine="regex_text_parser",
        ocr_status="extracted" if len(primary["missing_fields"]) < 6 else "no_text_detected",
        extracted=masked_extracted,
        missing_fields=primary["missing_fields"],
    )
    return {
        "extraction_id": extraction_id,
        "ocr_engine": "regex_text_parser",
        "ocr_status": "extracted" if len(primary["missing_fields"]) < 6 else "no_text_detected",
        "extracted": primary["extracted"],
        "extracted_legs": parsed_legs,
        "missing_fields": primary["missing_fields"],
        "warnings": primary["warnings"],
        "privacy_note": "Ticket text parsed in memory without storing sensitive files.",
    }


class ValidateLegsPayload(BaseModel):
    legs: List[Dict[str, Any]] = Field(..., min_length=1, max_length=6)


@router.post("/tickets/validate")
def validate_tickets(payload: ValidateLegsPayload):
    return validate_multi_leg_continuity(payload.legs)


@router.get("/journeys")
def list_journeys(user: Optional[dict] = Depends(get_current_user_optional)):
    if user is None:
        return {"journeys": [_build_demo_journey_payload()], "authenticated": False}

    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM journeys WHERE user_id = ? ORDER BY is_active DESC, id DESC",
            (user["id"],),
        ).fetchall()
        items = []
        for r in rows:
            leg_rows = conn.execute(
                "SELECT * FROM journey_legs WHERE journey_id = ? ORDER BY leg_order ASC",
                (r["id"],),
            ).fetchall()
            items.append(evaluate_full_journey(dict(r), [dict(l) for l in leg_rows]))
        return {"journeys": items, "authenticated": True}
    finally:
        conn.close()


@router.post("/journeys")
def create_journey(payload: CreateJourneyPayload, user: dict = Depends(get_current_user)):
    ts = now_iso()
    first = payload.legs[0]
    last = payload.legs[-1]
    title = payload.title or f"{first.origin} → {last.destination}"
    if len(payload.legs) >= 2 and not payload.title:
        mid_stops = " → ".join([l.origin for l in payload.legs] + [last.destination])
        title = mid_stops

    conn = get_connection()
    try:
        conn.execute("UPDATE journeys SET is_active = 0 WHERE user_id = ?", (user["id"],))
        cur = conn.execute(
            """
            INSERT INTO journeys (
                user_id, title, is_demo, is_active, data_source, created_at, updated_at
            ) VALUES (?, ?, ?, 1, ?, ?, ?)
            """,
            (
                user["id"],
                title,
                int(payload.is_demo),
                "SIMULATED_DEMO" if payload.is_demo else payload.data_source,
                ts,
                ts,
            ),
        )
        journey_id = int(cur.lastrowid)

        for idx, leg in enumerate(payload.legs, start=1):
            dep_min = parse_time_to_min(leg.scheduled_departure, fallback=1020)
            arr_min = parse_time_to_min(leg.scheduled_arrival, fallback=1200)
            conn.execute(
                """
                INSERT INTO journey_legs (
                    journey_id, leg_order, pnr_number, train_number, train_name,
                    origin, destination, boarding_station, journey_date,
                    scheduled_departure, scheduled_arrival, departure_min, arrival_min,
                    delay_minutes, is_cancelled, platform, platform_verified,
                    transfer_min_required, boarding_cutoff_min, extraction_source, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    journey_id,
                    idx,
                    leg.pnr_number,
                    leg.train_number.strip(),
                    leg.train_name.strip() or f"Train {leg.train_number}",
                    leg.origin.strip(),
                    leg.destination.strip(),
                    (leg.boarding_station or leg.origin).strip(),
                    leg.journey_date,
                    format_time_12h(dep_min),
                    format_time_12h(arr_min),
                    dep_min,
                    arr_min,
                    leg.delay_minutes,
                    int(leg.is_cancelled),
                    leg.platform,
                    int(leg.platform_verified),
                    leg.transfer_min_required,
                    leg.boarding_cutoff_min,
                    leg.extraction_source,
                    ts,
                ),
            )
        conn.commit()
    finally:
        conn.close()

    journey = _load_journey_with_legs(journey_id, user["id"])

    # Trigger initial smart notification if connection is already at risk
    pc = journey.get("primary_connection")
    if pc and pc["risk_level"] != "LOW":
        ev_type = (
            "missed_connection"
            if pc["connection_missed"]
            else ("critical_warning" if pc["risk_level"] == "HIGH" else "risk_increased")
        )
        create_journey_notification(
            user=user,
            journey_id=journey_id,
            event_type=ev_type,
            severity="critical" if pc["risk_level"] == "HIGH" else "warning",
            dedupe_key=f"j{journey_id}-initial-{ev_type}-{pc['remaining_buffer_minutes']}",
            params={
                "train": payload.legs[0].train_number,
                "delay": payload.legs[0].delay_minutes,
                "eta": pc["estimated_arrival"],
                "buffer": pc["remaining_buffer_minutes"],
                "station": pc["station"],
                "risk": pc["status_label"],
            },
        )

    return journey


@router.get("/journeys/{journey_id}")
def get_journey(journey_id: int, user: dict = Depends(get_current_user)):
    return _load_journey_with_legs(journey_id, user["id"])


@router.delete("/journeys/{journey_id}")
def delete_journey(journey_id: int, user: dict = Depends(get_current_user)):
    _load_journey_with_legs(journey_id, user["id"])  # ownership check
    conn = get_connection()
    try:
        conn.execute("DELETE FROM journeys WHERE id = ? AND user_id = ?", (journey_id, user["id"]))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()


@router.post("/journeys/{journey_id}/activate")
def activate_journey(journey_id: int, user: dict = Depends(get_current_user)):
    _load_journey_with_legs(journey_id, user["id"])
    conn = get_connection()
    try:
        conn.execute("UPDATE journeys SET is_active = 0 WHERE user_id = ?", (user["id"],))
        conn.execute(
            "UPDATE journeys SET is_active = 1, updated_at = ? WHERE id = ? AND user_id = ?",
            (now_iso(), journey_id, user["id"]),
        )
        conn.commit()
    finally:
        conn.close()
    return _load_journey_with_legs(journey_id, user["id"])


@router.post("/journeys/{journey_id}/simulate")
def simulate_journey_leg(
    journey_id: int,
    payload: SimulateLegUpdate,
    user: dict = Depends(get_current_user),
):
    before = _load_journey_with_legs(journey_id, user["id"])
    prev_pc = before.get("primary_connection")
    prev_risk = prev_pc["risk_level"] if prev_pc else "LOW"

    conn = get_connection()
    try:
        leg = conn.execute(
            "SELECT id, train_number FROM journey_legs WHERE id = ? AND journey_id = ?",
            (payload.leg_id, journey_id),
        ).fetchone()
        if leg is None:
            raise HTTPException(status_code=404, detail="Journey leg not found.")

        updates = ["delay_minutes = ?", "is_cancelled = ?"]
        vals: List[Any] = [payload.delay_minutes, int(payload.is_cancelled)]
        if payload.transfer_min_required is not None:
            updates.append("transfer_min_required = ?")
            vals.append(payload.transfer_min_required)
        if payload.platform is not None:
            updates.append("platform = ?")
            vals.append(payload.platform)
        if payload.platform_verified is not None:
            updates.append("platform_verified = ?")
            vals.append(int(payload.platform_verified))

        vals.append(payload.leg_id)
        conn.execute(f"UPDATE journey_legs SET {', '.join(updates)} WHERE id = ?", tuple(vals))
        conn.execute("UPDATE journeys SET updated_at = ? WHERE id = ?", (now_iso(), journey_id))
        conn.commit()
    finally:
        conn.close()

    after = _load_journey_with_legs(journey_id, user["id"])
    pc = after.get("primary_connection")

    # Emit smart deduplicated alert when meaningful change occurs
    if payload.is_cancelled:
        create_journey_notification(
            user=user,
            journey_id=journey_id,
            event_type="cancellation",
            severity="critical",
            dedupe_key=f"j{journey_id}-leg{payload.leg_id}-cancelled",
            params={"train": leg["train_number"]},
        )
    elif pc and pc["risk_level"] != prev_risk:
        ev_type = (
            "missed_connection"
            if pc["connection_missed"]
            else ("critical_warning" if pc["risk_level"] == "HIGH" else "risk_increased")
        )
        create_journey_notification(
            user=user,
            journey_id=journey_id,
            event_type=ev_type,
            severity="critical" if pc["risk_level"] == "HIGH" else ("warning" if pc["risk_level"] == "MEDIUM" else "info"),
            dedupe_key=f"j{journey_id}-risk-{pc['risk_level']}-{pc['remaining_buffer_minutes']}",
            params={
                "train": leg["train_number"],
                "delay": payload.delay_minutes,
                "eta": pc["estimated_arrival"],
                "buffer": pc["remaining_buffer_minutes"],
                "station": pc["station"],
                "risk": pc["status_label"],
            },
        )

    return after


@router.post("/journeys/{journey_id}/share")
def toggle_share_journey(
    journey_id: int,
    payload: ShareTogglePayload,
    user: dict = Depends(get_current_user),
):
    _load_journey_with_legs(journey_id, user["id"])
    if payload.enabled and not payload.consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit passenger consent is required before enabling journey sharing.",
        )

    conn = get_connection()
    try:
        token = None
        if payload.enabled:
            row = conn.execute("SELECT share_token FROM journeys WHERE id = ?", (journey_id,)).fetchone()
            token = row["share_token"] or secrets.token_urlsafe(12)
            conn.execute(
                "UPDATE journeys SET share_enabled = 1, share_token = ?, share_consent_at = ?, updated_at = ? WHERE id = ?",
                (token, now_iso(), now_iso(), journey_id),
            )
        else:
            conn.execute(
                "UPDATE journeys SET share_enabled = 0, updated_at = ? WHERE id = ?",
                (now_iso(), journey_id),
            )
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "share_enabled": payload.enabled, "share_token": token}


@router.get("/shared/{share_token}")
def get_shared_journey_status(share_token: str):
    """Privacy-safe read-only journey status view (no PNR, phone, or personal identifiers)."""
    conn = get_connection()
    try:
        j_row = conn.execute(
            "SELECT * FROM journeys WHERE share_token = ? AND share_enabled = 1",
            (share_token,),
        ).fetchone()
        if j_row is None:
            raise HTTPException(status_code=404, detail="Shared journey link not found or revoked.")
        leg_rows = conn.execute(
            "SELECT * FROM journey_legs WHERE journey_id = ? ORDER BY leg_order ASC",
            (j_row["id"],),
        ).fetchall()
        full = evaluate_full_journey(dict(j_row), [dict(l) for l in leg_rows])
        # Strip PNR and personal identifiers
        safe_legs = [
            {
                "train_number": l["train_number"],
                "train_name": l["train_name"],
                "origin": l["origin"],
                "destination": l["destination"],
                "scheduled_departure": l["scheduled_departure"],
                "estimated_arrival": l["estimated_arrival"],
                "delay_minutes": l["delay_minutes"],
                "is_cancelled": l["is_cancelled"],
            }
            for l in full["legs"]
        ]
        return {
            "title": full["title"],
            "data_source": full["data_source"],
            "is_demo": full["is_demo"],
            "updated_at": full["updated_at"],
            "legs": safe_legs,
            "primary_connection": full["primary_connection"],
        }
    finally:
        conn.close()


@router.get("/trusted-contacts")
def list_trusted_contacts(user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT id, name, relationship, phone_e164, consent_given, created_at FROM trusted_contacts WHERE user_id = ? ORDER BY id DESC",
            (user["id"],),
        ).fetchall()
        return {"contacts": [{**dict(r), "consent_given": bool(r["consent_given"])} for r in rows]}
    finally:
        conn.close()


@router.post("/trusted-contacts")
def add_trusted_contact(payload: TrustedContactPayload, user: dict = Depends(get_current_user)):
    if not payload.consent_given:
        raise HTTPException(status_code=400, detail="Consent is required to save a trusted contact.")
    try:
        phone_e164 = normalize_indian_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO trusted_contacts (user_id, name, relationship, phone_e164, consent_given, created_at)
            VALUES (?, ?, ?, ?, 1, ?)
            """,
            (user["id"], payload.name.strip(), payload.relationship.strip(), phone_e164, now_iso()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM trusted_contacts WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"contact": {**dict(row), "consent_given": bool(row["consent_given"])}}
    finally:
        conn.close()


@router.delete("/trusted-contacts/{contact_id}")
def delete_trusted_contact(contact_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        conn.execute("DELETE FROM trusted_contacts WHERE id = ? AND user_id = ?", (contact_id, user["id"]))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()
