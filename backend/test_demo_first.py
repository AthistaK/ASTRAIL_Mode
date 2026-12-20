"""End-to-end test suite for FOG MODE 2.0 Demo-First implementation."""

import os
import sys
import tempfile

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name

sys.path.insert(0, os.path.dirname(__file__))

from fastapi.testclient import TestClient
from app.database import init_db
from app.main import app
from app.services.sms_simulator import init_demo_tables


def run_demo_tests() -> None:
    init_db()
    init_demo_tables()
    c = TestClient(app)

    # 1. Sample tickets metadata & downloads (PDF + PNG)
    st = c.get("/api/demo/sample-tickets").json()
    assert len(st["tickets"]) == 2
    assert st["tickets"][0]["reference"] == "FM1001"
    assert st["tickets"][1]["reference"] == "FM1002"

    for tid in ("ticket-1", "ticket-2"):
        pdf = c.get(f"/api/demo/sample-tickets/{tid}/download?format=pdf")
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
        # Pass PDF straight through existing OCR pipeline!
        ocr_pdf = c.post("/api/v2/tickets/ocr", files={"file": (f"{tid}.pdf", pdf.content, "application/pdf")})
        assert ocr_pdf.status_code == 200, ocr_pdf.text
        ext = ocr_pdf.json()["extracted"]
        if tid == "ticket-1":
            assert ext["pnr_number"] == "FM1001", ext
            assert ext["train_number"] == "FM101", ext
            assert ext["origin"] == "Chennai" and ext["destination"] == "Mumbai", ext
        else:
            assert ext["pnr_number"] == "FM1002", ext
            assert ext["train_number"] == "FM202", ext
            assert ext["origin"] == "Mumbai" and ext["destination"] == "Delhi", ext

        png = c.get(f"/api/demo/sample-tickets/{tid}/download?format=png")
        assert png.status_code == 200 and png.content.startswith(b"\x89PNG")
        ocr_png = c.post("/api/v2/tickets/ocr", files={"file": (f"{tid}.png", png.content, "image/png")})
        assert ocr_png.status_code == 200
        assert ocr_png.json()["ocr_engine"] == "rapidocr"

    # 2. Initial demo state math
    init_state = c.post("/api/demo/reset").json()["state"]
    assert init_state["risk"]["available_transfer_minutes"] == 15
    assert init_state["risk"]["estimated_transfer_minutes"] == 10
    assert init_state["risk"]["connection_buffer_minutes"] == 5
    assert init_state["risk"]["risk_level"] == "HIGH"

    # 3. Unknown / invalid SMS rejected cleanly (400)
    bad_sms = c.post("/api/demo/process-sms", json={"message": "Train XYZ999 is late 20 minutes"})
    assert bad_sms.status_code == 400
    assert "Unknown train" in bad_sms.json()["detail"]

    # 4. Message 1: 30-minute delay -> CRITICAL (-15m available, -25m buffer)
    m1 = c.post(
        "/api/demo/process-sms",
        json={"message": "Your source train FM101 is running 30 minutes late. Expected arrival at Mumbai: 6:00 PM instead of 5:30 PM."},
    ).json()["state"]
    assert m1["source_train"]["predicted_arrival"] == "6:00 PM"
    assert m1["risk"]["available_transfer_minutes"] == -15
    assert m1["risk"]["connection_buffer_minutes"] == -25
    assert m1["risk"]["risk_level"] == "CRITICAL"
    assert len(m1["recovery_options"]) >= 2

    # 5. Message 2: Platform change P4 -> P8 updates walking time to 15m
    m2 = c.post(
        "/api/demo/process-sms",
        json={"message": "Update for connecting train FM202: departure platform changed from Platform 4 to Platform 8."},
    ).json()["state"]
    assert m2["connecting_train"]["platform"] == "Platform 8"
    assert m2["platform_transfer"]["estimated_walking_minutes"] == 15
    assert m2["platform_transfer"]["platform_changed"] is True

    # 6. Message 3: Approaching departure (5 min)
    m3 = c.post(
        "/api/demo/process-sms",
        json={"message": "Your connecting train FM202 is scheduled to depart in 5 minutes."},
    ).json()["state"]
    assert m3["connecting_train"]["approaching_departure_min"] == 5

    # 7. Message 4: Severe 45-min delay
    m4 = c.post(
        "/api/demo/process-sms",
        json={"message": "Your source train FM101 is running 45 minutes late. Revised arrival at Mumbai: 6:15 PM."},
    ).json()["state"]
    assert m4["source_train"]["predicted_arrival"] == "6:15 PM"

    # 8. Message 5: Train cancellation
    m5 = c.post(
        "/api/demo/process-sms",
        json={"message": "Your connecting train FM202 has been marked cancelled in the simulated scenario."},
    ).json()["state"]
    assert m5["connecting_train"]["is_cancelled"] is True
    assert m5["risk"]["risk_level"] == "CRITICAL"

    # 9. Demo control buttons + reminders + mode switch + AWS status
    assert c.post("/api/demo/event", json={"action": "delay_10"}).status_code == 200
    assert c.post("/api/demo/event", json={"action": "delay_20"}).status_code == 200
    assert c.post("/api/demo/event", json={"action": "reminder_1h"}).status_code == 200
    assert c.post("/api/demo/event", json={"action": "reminder_5m"}).status_code == 200
    assert c.get("/api/demo/aws-status").json()["local_mode"] is True

    live_mode = c.post("/api/demo/mode", json={"mode": "LIVE"}).json()["state"]
    assert live_mode["mode"] == "LIVE" and live_mode["live_available"] is False and live_mode["live_error"]

    # 10. Simulation engine controls (start/pause/resume/speed/advance/restart)
    sim0 = c.get("/api/demo/simulation/state").json()["simulation"]
    assert sim0["status"] in ("running", "paused", "completed")
    assert c.post("/api/demo/simulation/pause").json()["state"]["simulation"]["status"] == "paused"
    assert c.post("/api/demo/simulation/speed", json={"speed": 5}).json()["state"]["simulation"]["speed"] == 5.0
    adv1 = c.post("/api/demo/simulation/advance").json()["state"]["simulation"]
    assert adv1["progress_percent"] > 0
    assert c.post("/api/demo/simulation/resume").json()["state"]["simulation"]["status"] == "running"
    rst_sim = c.post("/api/demo/simulation/restart").json()["state"]["simulation"]
    assert rst_sim["status"] == "running" and rst_sim["progress_percent"] <= 5.0

    # 11. Combined two-ticket confirm + optional SMS/EMAIL railway messages
    preview = c.post(
        "/api/demo/parse-messages",
        json={
            "source_train_number": "FM101",
            "connecting_train_number": "FM202",
            "messages": [
                {"text": "Your train FM101 is running 30 minutes late. Expected arrival at Mumbai: 6:00 PM instead of 5:30 PM.", "channel": "SMS"},
                {"text": "Your connecting train FM202 departure platform has changed to Platform 8.", "channel": "EMAIL"},
                {"text": "Random unrelated text without any train.", "channel": "SMS"},
            ],
        },
    ).json()
    assert preview["valid_count"] == 2 and preview["invalid_count"] == 1, preview

    t1, t2 = st["tickets"][0], st["tickets"][1]
    combo = c.post(
        "/api/demo/confirm-two-tickets",
        json={
            "source_ticket": t1,
            "connecting_ticket": t2,
            "messages": [
                {"text": "Your train FM101 is running 30 minutes late. Expected arrival at Mumbai: 6:00 PM instead of 5:30 PM.", "channel": "SMS"},
                {"text": "Your connecting train FM202 departure platform has changed to Platform 8.", "channel": "EMAIL"},
            ],
        },
    ).json()["state"]
    assert combo["risk"]["risk_level"] == "CRITICAL"
    assert combo["connecting_train"]["platform"] == "Platform 8"
    assert combo["station_progression"][4]["scheduled_arrival"] != "—"
    assert combo["station_progression"][4]["delay_minutes"] == 30
    assert any("[EMAIL · Manual]" in (e.get("raw_message") or "") for e in combo["events"])

    # 12. Full automated lifecycle notification engine (no manual SMS required!)
    t1, t2 = st["tickets"][0], st["tickets"][1]
    auto_start = c.post("/api/demo/confirm-two-tickets", json={"source_ticket": t1, "connecting_ticket": t2}).json()["state"]
    assert any(n["event_type"] == "journey_confirmed" for n in auto_start["notifications"]), auto_start["notifications"]
    assert len(auto_start["scheduled_notifications"]) == 6
    assert auto_start["sms_provider_status"]["sms_live"] is False
    assert auto_start["notifications"][0]["delivery_status"] == "Generated"

    # Restart + advance through all 8 stations -> auto-fires reminders, interchange, connecting departure, completion!
    c.post("/api/demo/simulation/restart")
    c.post("/api/demo/event", json={"action": "delay_30"})
    for _ in range(8):
        final_auto = c.post("/api/demo/simulation/advance").json()["state"]
    ev_types = {n["event_type"] for n in final_auto["notifications"]}
    for expected in (
        "journey_confirmed",
        "departure_1h",
        "departure_30m",
        "departure_5m",
        "delay_update",
        "critical_missed_connection",
        "interchange_arrival",
        "connecting_reminder_1h",
        "connecting_reminder_5m",
        "connecting_departed",
        "journey_completed",
    ):
        assert expected in ev_types, f"Missing automated notification {expected}; got {sorted(ev_types)}"

    # Verify zero duplicate critical alerts when same delay triggers again
    crit_before = sum(1 for n in final_auto["notifications"] if n["event_type"] == "critical_missed_connection")
    after_dup = c.post("/api/demo/event", json={"action": "delay_30"}).json()["state"]
    crit_after = sum(1 for n in after_dup["notifications"] if n["event_type"] == "critical_missed_connection")
    assert crit_after == crit_before

    # 13. Reset restores clean state
    reset = c.post("/api/demo/reset").json()["state"]
    assert reset["mode"] == "DEMO" and reset["source_train"]["delay_minutes"] == 0
    assert reset["connecting_train"]["is_cancelled"] is False

    # 11. Station mismatch validation on two-ticket confirm
    bad_confirm = c.post(
        "/api/demo/confirm-two-tickets",
        json={
            "source_ticket": {"train_number": "DEMO101", "origin": "Chennai", "destination": "Pune", "scheduled_departure": "9:00 AM", "scheduled_arrival": "5:30 PM"},
            "connecting_ticket": {"train_number": "DEMO202", "origin": "Mumbai", "destination": "Delhi", "scheduled_departure": "5:45 PM", "scheduled_arrival": "9:30 PM"},
        },
    )
    assert bad_confirm.status_code == 400 and "mismatch" in bad_confirm.json()["detail"].lower()

    print("ALL_DEMO_FIRST_BACKEND_TESTS_PASSED")


if __name__ == "__main__":
    try:
        run_demo_tests()
    finally:
        try:
            os.remove(tmp_db.name)
        except OSError:
            pass
