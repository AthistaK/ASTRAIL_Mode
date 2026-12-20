"""Demo-First API routes: sample tickets, SMS simulator, controls, risk, AWS status."""

from typing import Any, Dict, Literal, Optional
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.database import get_connection
from app.services.aws_readiness import get_aws_readiness_status
from app.services.sample_tickets import get_sample_tickets_metadata, render_sample_ticket
from app.services.sms_simulator import (
    apply_demo_event,
    build_demo_state,
    control_simulation,
    parse_railway_message,
    process_sms_message,
    reset_demo_scenario,
    save_confirmed_two_ticket_journey,
    set_demo_mode,
)

router = APIRouter(prefix="/api/demo", tags=["demo"])


class ProcessSmsPayload(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    channel: Literal["SMS", "EMAIL"] = "SMS"


class RailwayMessageItem(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    channel: Literal["SMS", "EMAIL"] = "SMS"


class ParseMessagesPayload(BaseModel):
    source_train_number: str = ""
    connecting_train_number: str = ""
    messages: list[RailwayMessageItem] = Field(default_factory=list)


class DemoEventPayload(BaseModel):
    action: Literal[
        "delay_10",
        "delay_20",
        "delay_30",
        "delay_45",
        "platform_change",
        "approaching_departure",
        "cancel_connecting",
        "reminder_1h",
        "reminder_5m",
    ]


class ModePayload(BaseModel):
    mode: Literal["DEMO", "LIVE"]


class TwoTicketConfirmPayload(BaseModel):
    source_ticket: Dict[str, Any]
    connecting_ticket: Dict[str, Any]
    messages: list[RailwayMessageItem] = Field(default_factory=list)


class SimSpeedPayload(BaseModel):
    speed: Literal[1, 2, 5]


@router.get("/state")
def get_demo_state():
    return build_demo_state()


@router.get("/sample-tickets")
def list_sample_tickets():
    return {
        "tickets": get_sample_tickets_metadata(),
        "watermark": "DEMO / NOT VALID FOR TRAVEL",
        "download_formats": ["pdf", "png"],
    }


@router.get("/sample-tickets/{ticket_id}/download")
def download_sample_ticket(
    ticket_id: str,
    format: Literal["pdf", "png"] = Query(default="pdf"),
):
    try:
        raw, media_type, filename = render_sample_ticket(ticket_id, fmt=format)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return Response(
        content=raw,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/load-sample-journey")
def load_sample_journey():
    state = reset_demo_scenario()
    return {"ok": True, "summary": "Loaded Southern Horizon Express (FM101) → Western Capital Express (FM202).", "state": state}


@router.post("/parse-messages")
def parse_messages_preview(payload: ParseMessagesPayload):
    """Dry-run parse passenger-supplied SMS/Email messages before confirming the journey."""
    src_num = payload.source_train_number
    dst_num = payload.connecting_train_number
    if not src_num or not dst_num:
        st = build_demo_state()
        src_num = src_num or st["source_train"]["train_number"]
        dst_num = dst_num or st["connecting_train"]["train_number"]
    results = [
        parse_railway_message(m.text, src_num, dst_num, channel=m.channel)
        for m in payload.messages[:10]
    ]
    return {
        "ok": True,
        "results": results,
        "valid_count": sum(1 for r in results if r["valid"]),
        "invalid_count": sum(1 for r in results if not r["valid"]),
        "data_origin": "passenger_supplied_unverified",
    }


@router.post("/confirm-two-tickets")
def confirm_two_tickets(payload: TwoTicketConfirmPayload):
    try:
        msgs = [{"text": m.text, "channel": m.channel} for m in payload.messages]
        state = save_confirmed_two_ticket_journey(
            payload.source_ticket,
            payload.connecting_ticket,
            messages=msgs if msgs else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"ok": True, "summary": "Two-ticket journey confirmed.", "state": state}


@router.post("/process-sms")
def process_sms(payload: ProcessSmsPayload):
    try:
        state, summary = process_sms_message(payload.message, channel=payload.channel)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"ok": True, "summary": summary, "state": state}


@router.post("/event")
def trigger_demo_event(payload: DemoEventPayload):
    action = payload.action
    if action == "delay_10":
        state, summary = apply_demo_event("delay", delay_minutes=10)
    elif action == "delay_20":
        state, summary = apply_demo_event("delay", delay_minutes=20)
    elif action == "delay_30":
        state, summary = apply_demo_event("delay", delay_minutes=30)
    elif action == "delay_45":
        state, summary = apply_demo_event("delay", delay_minutes=45)
    elif action == "platform_change":
        state, summary = apply_demo_event("platform_change")
    elif action == "approaching_departure":
        state, summary = apply_demo_event("approaching_departure", approaching_min=5)
    elif action == "cancel_connecting":
        state, summary = apply_demo_event("cancellation")
    elif action == "reminder_1h":
        state, summary = apply_demo_event("reminder_1h")
    elif action == "reminder_5m":
        state, summary = apply_demo_event("reminder_5m")
    else:
        raise HTTPException(status_code=400, detail="Unsupported action.")
    return {"ok": True, "summary": summary, "state": state}


@router.post("/reset")
def reset_demo():
    state = reset_demo_scenario()
    return {"ok": True, "summary": "Journey reset to initial schedule (FM101 5:30 PM → FM202 5:45 PM).", "state": state}


@router.post("/mode")
def switch_mode(payload: ModePayload):
    state = set_demo_mode(payload.mode)
    return {"ok": True, "state": state}


@router.post("/notifications/{notif_id}/read")
def mark_demo_notif_read(notif_id: int):
    conn = get_connection()
    try:
        conn.execute("UPDATE demo_notifications SET is_read = 1 WHERE id = ?", (notif_id,))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_demo_notifs_read():
    conn = get_connection()
    try:
        conn.execute("UPDATE demo_notifications SET is_read = 1")
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


@router.get("/aws-status")
def aws_status():
    return get_aws_readiness_status()


@router.get("/simulation/state")
def get_simulation_state():
    return build_demo_state()


@router.post("/simulation/start")
def start_simulation():
    state, summary = control_simulation("start")
    return {"ok": True, "summary": summary, "state": state}


@router.post("/simulation/pause")
def pause_simulation():
    state, summary = control_simulation("pause")
    return {"ok": True, "summary": summary, "state": state}


@router.post("/simulation/resume")
def resume_simulation():
    state, summary = control_simulation("resume")
    return {"ok": True, "summary": summary, "state": state}


@router.post("/simulation/restart")
def restart_simulation():
    state, summary = control_simulation("restart")
    return {"ok": True, "summary": summary, "state": state}


@router.post("/simulation/speed")
def set_simulation_speed(payload: SimSpeedPayload):
    try:
        state, summary = control_simulation("speed", speed=float(payload.speed))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"ok": True, "summary": summary, "state": state}


@router.post("/simulation/advance")
def advance_simulation_station():
    state, summary = control_simulation("advance")
    return {"ok": True, "summary": summary, "state": state}
