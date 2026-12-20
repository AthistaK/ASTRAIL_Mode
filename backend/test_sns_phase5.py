"""Phase 5 tests: AWS SNS notification integration, retries, deduplication, and secure APIs."""

from datetime import datetime, timedelta, timezone
import json
import os
import sys
import tempfile
from unittest.mock import MagicMock

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name

sys.path.insert(0, os.path.dirname(__file__))

from app.config import Settings
from app.database import init_db
from app.main import app
from app.services.auth_service import get_current_user
from app.services.aws_client import AWSClientManager
from app.services.dynamodb_service import DynamoDBService
from app.services.risk_assessment_service import (
    assess_connection_reliability,
    persist_assessment_and_apply_policy,
)
from app.services.sms_simulator import init_demo_tables
from app.services.sns_notification_service import (
    SNSNotificationService,
    format_sns_alert_payload,
)


def _cfg(**overrides) -> Settings:
    cfg = Settings()
    cfg.AWS_ENABLED = overrides.get("AWS_ENABLED", True)
    cfg.AWS_REGION = "ap-south-1"
    cfg.SNS_TOPIC_NAME = "fog-mode-alerts"
    cfg.SNS_TOPIC_ARN = overrides.get("SNS_TOPIC_ARN", "arn:aws:sns:ap-south-1:123456789012:fog-mode-alerts")
    cfg.SNS_EMAIL_ENABLED = overrides.get("SNS_EMAIL_ENABLED", True)
    cfg.SNS_SMS_ENABLED = overrides.get("SNS_SMS_ENABLED", False)
    cfg.SNS_PUBLISH_MAX_RETRIES = overrides.get("SNS_PUBLISH_MAX_RETRIES", 2)
    cfg.DYNAMODB_TABLE_RISK_ASSESSMENTS = "FogRiskAssessments"
    cfg.DYNAMODB_TABLE_ALERT_RECORDS = "FogAlertRecords"
    return cfg


def test_format_sns_alert_payload_contains_required_fields():
    res = format_sns_alert_payload(
        journey_id="j_100",
        journey_title="Madurai -> Chennai -> Bengaluru",
        station="Chennai",
        first_train_delay_min=35,
        estimated_arrival="6:05 PM",
        connecting_departure="6:20 PM",
        remaining_buffer_min=15,
        risk_level="CRITICAL",
        alert_type="critical_warning",
        reason="Safety margin is -5 min.",
        recommended_action="Switch to backup train 12007.",
        recommendation_verified=True,
    )
    assert len(res["subject"]) <= 100
    msg = res["message"]
    assert "j_100" in msg
    assert "Chennai" in msg
    assert "35 min" in msg
    assert "6:05 PM" in msg
    assert "6:20 PM" in msg
    assert "15 min" in msg
    assert "CRITICAL" in msg
    assert "Safety margin is -5 min." in msg
    assert "Recommended Next Action (Verified): Switch to backup train 12007." in msg


def test_sns_publish_success_retry_and_failure_recording():
    cfg = _cfg(SNS_PUBLISH_MAX_RETRIES=2)
    mgr = AWSClientManager(cfg)
    ddb = MagicMock(spec=DynamoDBService)

    # 1. Transient failure then success on retry
    sns_mock = MagicMock()
    sns_mock.publish.side_effect = [
        ClientError({"Error": {"Code": "InternalError", "Message": "Transient"}}, "Publish"),
        {"MessageId": "sns-msg-retry-ok"},
    ]
    mgr.get_sns_client = lambda: sns_mock  # type: ignore[method-assign]

    svc = SNSNotificationService(manager=mgr, ddb=ddb, cfg=cfg)
    res = svc.publish_alert(
        journey_id="j_1",
        dedupe_key="dk_1",
        alert_type="critical_warning",
        subject="Alert",
        message="Body",
        retry_delay_sec=0,
    )
    assert res["ok"] is True
    assert res["published"] is True
    assert res["delivery_confirmed"] is False
    assert res["sns_status"] == "PUBLISHED_TO_SNS"
    assert res["sns_message_id"] == "sns-msg-retry-ok"
    assert sns_mock.publish.call_count == 2
    assert ddb.update_alert_sns_status.call_count == 1
    assert ddb.update_alert_sns_status.call_args.kwargs["sns_status"] == "PUBLISHED_TO_SNS"
    assert ddb.update_alert_sns_status.call_args.kwargs["published_at"] is not None

    # 2. All retries exhausted -> FAILED recorded safely
    ddb.reset_mock()
    sns_fail = MagicMock()
    sns_fail.publish.side_effect = ClientError(
        {"Error": {"Code": "EndpointDisabled", "Message": "SNS unavailable"}}, "Publish"
    )
    mgr.get_sns_client = lambda: sns_fail  # type: ignore[method-assign]
    res_fail = svc.publish_alert(
        journey_id="j_1",
        dedupe_key="dk_2",
        alert_type="risk_escalated",
        subject="Alert",
        message="Body",
        retry_delay_sec=0,
    )
    assert res_fail["ok"] is False
    assert res_fail["published"] is False
    assert res_fail["delivery_confirmed"] is False
    assert res_fail["sns_status"] == "FAILED"
    assert sns_fail.publish.call_count == 3
    assert ddb.update_alert_sns_status.call_args.kwargs["sns_status"] == "FAILED"


def test_duplicate_alert_prevents_duplicate_sns_publish():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    cfg = _cfg()
    mgr = AWSClientManager(cfg)

    r_table = MagicMock()
    r_table.query.return_value = {"Items": [{"risk_level": "LOW"}]}
    r_table.put_item.return_value = {}

    a_stored = {}
    a_table = MagicMock()

    def a_put(Item, ConditionExpression=None):
        k = (Item["journey_id"], Item["dedupe_key"])
        if ConditionExpression and k in a_stored:
            raise ClientError({"Error": {"Code": "ConditionalCheckFailedException", "Message": "Dup"}}, "PutItem")
        a_stored[k] = Item

    def a_update(Key, UpdateExpression, ExpressionAttributeValues, ConditionExpression, ReturnValues):
        k = (Key["journey_id"], Key["dedupe_key"])
        a_stored[k]["sns_status"] = ExpressionAttributeValues[":sns_status"]
        a_stored[k]["sns_message_id"] = ExpressionAttributeValues.get(":mid")
        return {"Attributes": a_stored[k]}

    a_table.put_item.side_effect = a_put
    a_table.update_item.side_effect = a_update
    a_table.query.return_value = {"Items": []}  # simulate race where query didn't see it yet

    ddb_resource = MagicMock()
    ddb_resource.Table.side_effect = lambda name: {"FogRiskAssessments": r_table, "FogAlertRecords": a_table}[name]
    mgr.get_dynamodb_resource = lambda: ddb_resource  # type: ignore[method-assign]

    sns_mock = MagicMock()
    sns_mock.publish.return_value = {"MessageId": "sns-once-only"}
    mgr.get_sns_client = lambda: sns_mock  # type: ignore[method-assign]

    ddb = DynamoDBService(manager=mgr, cfg=cfg)
    sns_svc = SNSNotificationService(manager=mgr, ddb=ddb, cfg=cfg)

    obs = (now - timedelta(minutes=1)).isoformat()
    leg_a = {
        "train_number": "12636",
        "origin": "Madurai",
        "destination": "Chennai",
        "arrival_min": 1050,
        "delay_minutes": 35,
        "platform": "Platform 4",
        "platform_verified": True,
        "transfer_min_required": 15,
        "last_observed_at": obs,
        "confidence": 0.95,
    }
    leg_b = {
        "train_number": "12028",
        "origin": "Chennai",
        "destination": "Bengaluru",
        "departure_min": 1100,
        "delay_minutes": 0,
        "platform": "Platform 4",
        "platform_verified": True,
        "boarding_cutoff_min": 5,
    }
    assessment = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)

    out1 = persist_assessment_and_apply_policy("j_dup", "u_1", assessment, ddb=ddb, cfg=cfg, now_dt=now, sns_service=sns_svc)
    out2 = persist_assessment_and_apply_policy("j_dup", "u_1", assessment, ddb=ddb, cfg=cfg, now_dt=now, sns_service=sns_svc)

    assert out1["sns_result"]["published"] is True
    assert out2["alert_record"]["deduplicated"] is True
    assert out2["sns_result"] is None
    assert sns_mock.publish.call_count == 1


def test_subscribe_email_and_secure_endpoints():
    init_db()
    init_demo_tables()

    # Create a test user in SQLite
    from app.database import get_connection, now_iso
    conn = get_connection()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO users (id, phone_e164, full_name, is_verified, is_guest, created_at, updated_at) VALUES (999, '+919999999999', 'Verified User', 1, 0, ?, ?)",
            (now_iso(), now_iso()),
        )
        conn.commit()
    finally:
        conn.close()

    app.dependency_overrides[get_current_user] = lambda: {
        "id": 999,
        "phone_e164": "+919999999999",
        "full_name": "Verified User",
        "is_verified": True,
        "is_guest": False,
    }
    try:
        client = TestClient(app)

        # Subscribe email (AWS disabled in default test env -> safe local response + confirmation note)
        r_sub = client.post("/api/v2/notifications/sns/subscribe-email", json={"email": "traveller@example.com"})
        assert r_sub.status_code == 200
        body = r_sub.json()
        assert body["confirmation_required"] is True
        assert body["preferences"]["email_address"] == "traveller@example.com"
        assert body["preferences"]["email_alerts_enabled"] is True
        assert "arn:aws:sns" not in json.dumps(body)

        # Invalid email rejected
        r_bad = client.post("/api/v2/notifications/sns/subscribe-email", json={"email": "not-an-email"})
        assert r_bad.status_code == 400

        # SNS SMS remains disabled by default even if requested
        r_pref = client.patch("/api/v2/notifications/preferences", json={"sns_sms_enabled": True, "email_alerts_enabled": True})
        assert r_pref.status_code == 200
        assert r_pref.json()["preferences"]["sns_sms_enabled"] is False

        # Alert history falls back safely to SQLite
        r_hist = client.get("/api/v2/notifications/aws-history")
        assert r_hist.status_code == 200
        assert r_hist.json()["source"] == "sqlite_fallback"
    finally:
        app.dependency_overrides.clear()

    # Guest / unverified user cannot subscribe email
    app.dependency_overrides[get_current_user] = lambda: {
        "id": 998,
        "phone_e164": "+910000000000",
        "is_verified": False,
        "is_guest": True,
    }
    try:
        client = TestClient(app)
        r_guest = client.post("/api/v2/notifications/sns/subscribe-email", json={"email": "guest@example.com"})
        assert r_guest.status_code == 403
    finally:
        app.dependency_overrides.clear()
