"""End-to-end backend test suite for FOG MODE 2.0 (preserves v1 + tests all v2 flows)."""

import io
import os
import sys
import tempfile

# Use an isolated temporary SQLite database for testing
tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name
os.environ["FOG_MODE_ENV"] = "development"
os.environ["FOG_MODE_DEV_EXPOSE_OTP"] = "true"
os.environ["FOG_MODE_OTP_COOLDOWN_SECONDS"] = "0"

sys.path.insert(0, os.path.dirname(__file__))

from fastapi.testclient import TestClient
from PIL import Image

from app.database import init_db
from app.main import app


def run_tests() -> None:
    init_db()
    client = TestClient(app)

    # 1. Health check
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["version"] == "2.0.0"

    # 2. Preserved v1 endpoints
    v1 = client.get("/api/journey")
    assert v1.status_code == 200
    assert v1.json()["risk"]["delay_minutes"] == 40
    assert v1.json()["risk"]["remaining_buffer_minutes"] == 10
    assert v1.json()["risk"]["risk_level"] == "MEDIUM"
    assert client.post("/api/journey/simulate", json={"delay_minutes": 45}).json()["risk"]["risk_level"] == "HIGH"
    assert client.post("/api/journey/reset").json()["risk"]["delay_minutes"] == 40

    # 3. Mobile +91 OTP signup, bad OTP check, verification & session
    bad_phone = client.post("/api/auth/request-otp", json={"phone": "12345"})
    assert bad_phone.status_code in (400, 422)

    otp_req = client.post("/api/auth/request-otp", json={"phone": "9876543210", "purpose": "signup"})
    assert otp_req.status_code == 200
    otp_data = otp_req.json()
    assert otp_data["phone_e164"] == "+919876543210"
    assert otp_data["delivery_status"] == "dev_simulated"
    dev_otp = otp_data["dev_otp"]

    # Wrong OTP rejected
    bad_ver = client.post("/api/auth/verify-otp", json={"phone": "+919876543210", "otp": "000000" if dev_otp != "000000" else "111111"})
    assert bad_ver.status_code == 400

    # Right OTP succeeds & creates session
    ver = client.post("/api/auth/verify-otp", json={"phone": "+919876543210", "otp": dev_otp, "full_name": "Ananya"})
    assert ver.status_code == 200
    token = ver.json()["access_token"]
    assert ver.json()["user"]["full_name"] == "Ananya"
    headers = {"Authorization": f"Bearer {token}"}

    # Unauthorized protection
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    # 4. Ticket SMS text parser (no fabrication)
    txt_res = client.post(
        "/api/v2/tickets/parse-text",
        json={"raw_text": "PNR 4512345678 Train 12636 Pandian Exp From MDU To MAS Date 20-12-2026 Dep 17:00 Arr 20:00"},
    )
    assert txt_res.status_code == 200
    ext = txt_res.json()["extracted"]
    assert ext["pnr_number"] == "4512345678"
    assert ext["train_number"] == "12636"
    assert ext["origin"] == "Madurai"
    assert ext["destination"] == "Chennai"
    assert ext["scheduled_departure"] == "5:00 PM"
    assert ext["scheduled_arrival"] == "8:00 PM"

    # 5. Ticket image upload OCR (in-memory, honest status when no tesseract)
    buf = io.BytesIO()
    Image.new("RGB", (200, 100), color="white").save(buf, format="PNG")
    img_res = client.post(
        "/api/v2/tickets/ocr",
        files={"file": ("ticket.png", buf.getvalue(), "image/png")},
        headers=headers,
    )
    assert img_res.status_code == 200
    assert img_res.json()["image_meta"]["original_image_retained"] is False

    # 6. Multi-stop journey creation (3 legs = 2 connections)
    j_res = client.post(
        "/api/v2/journeys",
        headers=headers,
        json={
            "legs": [
                {
                    "train_number": "12636",
                    "train_name": "Pandian Express",
                    "origin": "Madurai",
                    "destination": "Chennai",
                    "scheduled_departure": "5:00 PM",
                    "scheduled_arrival": "8:00 PM",
                    "delay_minutes": 40,
                },
                {
                    "train_number": "12608",
                    "train_name": "Lalbagh Express",
                    "origin": "Chennai",
                    "destination": "Bengaluru",
                    "scheduled_departure": "8:50 PM",
                    "scheduled_arrival": "10:30 PM",
                    "delay_minutes": 0,
                },
                {
                    "train_number": "16590",
                    "train_name": "Rani Chennamma Exp",
                    "origin": "Bengaluru",
                    "destination": "Hubballi",
                    "scheduled_departure": "11:15 PM",
                    "scheduled_arrival": "6:30 AM",
                    "delay_minutes": 0,
                },
            ]
        },
    )
    assert j_res.status_code == 200
    j_data = j_res.json()
    jid = j_data["id"]
    assert len(j_data["connections"]) == 2
    assert j_data["primary_connection"]["remaining_buffer_minutes"] == 10

    # 7. Simulation & cancellation triggers deduplicated notification
    leg1_id = j_data["legs"][0]["id"]
    sim_res = client.post(
        f"/api/v2/journeys/{jid}/simulate",
        headers=headers,
        json={"leg_id": leg1_id, "delay_minutes": 65, "is_cancelled": False},
    )
    assert sim_res.status_code == 200
    assert sim_res.json()["primary_connection"]["connection_missed"] is True

    # 8. Notifications recorded & honest delivery status
    notifs = client.get("/api/v2/notifications", headers=headers).json()
    assert len(notifs["notifications"]) >= 2
    sms_notifs = [n for n in notifs["notifications"] if n["channel"] == "sms"]
    assert sms_notifs and sms_notifs[0]["delivery_status"] == "dev_simulated"

    # 9. FOG AI context-aware chatbot in English & Tamil
    ai_en = client.post(
        "/api/v2/ai/chat",
        headers=headers,
        json={"journey_id": jid, "message": "Will I catch my connecting train?", "language": "en"},
    ).json()
    assert ("miss" in ai_en["reply"].lower()) and ai_en["pii_exposed"] is False

    ai_ta = client.post(
        "/api/v2/ai/chat",
        headers=headers,
        json={"journey_id": jid, "message": "Explain my journey in Tamil", "language": "en"},
    ).json()
    assert ai_ta["language"] == "ta"

    # 10. Consent-based family sharing (no PII leaked)
    no_consent = client.post(f"/api/v2/journeys/{jid}/share", headers=headers, json={"enabled": True, "consent_confirmed": False})
    assert no_consent.status_code == 400
    share_ok = client.post(f"/api/v2/journeys/{jid}/share", headers=headers, json={"enabled": True, "consent_confirmed": True}).json()
    shared = client.get(f"/api/v2/shared/{share_ok['share_token']}").json()
    assert "pnr_number" not in str(shared) and "9876543210" not in str(shared)

    # 11. Trusted contacts CRUD
    tc = client.post(
        "/api/v2/trusted-contacts",
        headers=headers,
        json={"name": "Amma", "relationship": "Mother", "phone": "9840012345", "consent_given": True},
    )
    assert tc.status_code == 200
    assert len(client.get("/api/v2/trusted-contacts", headers=headers).json()["contacts"]) == 1

    # 12. Profile, tutorial completion & accessibility prefs update
    prof = client.patch(
        "/api/v2/profile",
        headers=headers,
        json={"preferred_language": "ta", "accessibility_large_text": True, "onboarding_completed": True, "tutorial_completed": True},
    )
    assert prof.status_code == 200
    assert prof.json()["user"]["preferred_language"] == "ta"
    assert prof.json()["user"]["accessibility_large_text"] is True
    assert prof.json()["user"]["tutorial_completed"] is True

    # 12b. Multi-leg continuity validation endpoint (station mismatch + overnight + short transfer)
    val = client.post(
        "/api/v2/tickets/validate",
        json={
            "legs": [
                {
                    "train_number": "12636",
                    "origin": "Madurai",
                    "destination": "Chennai",
                    "scheduled_departure": "5:00 PM",
                    "scheduled_arrival": "8:00 PM",
                    "transfer_min_required": 15,
                    "boarding_cutoff_min": 5,
                },
                {
                    "train_number": "12608",
                    "origin": "Salem",
                    "destination": "Bengaluru",
                    "scheduled_departure": "8:10 PM",
                    "scheduled_arrival": "11:00 PM",
                },
            ]
        },
    ).json()
    assert val["valid"] is True
    assert any("Station mismatch" in w for w in val["warnings"])
    assert any("Short transfer" in w for w in val["warnings"])

    # 12c. Real OCR engine active check (RapidOCR + PyPDF)
    prov = client.get("/api/v2/provider-status").json()
    assert prov["ocr"]["active_engine"] == "rapidocr"
    assert prov["ocr"]["pdf_parser_available"] is True

    # 13. Logout revokes token
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401

    print("ALL_FOG_MODE_2_0_BACKEND_TESTS_PASSED")


if __name__ == "__main__":
    try:
        run_tests()
    finally:
        try:
            os.remove(tmp_db.name)
        except OSError:
            pass
