"""Phase 1 tests: AWS configuration, boto3 client manager, safe fallbacks, and health endpoints."""

import json
import os
import sys
import tempfile
from unittest.mock import MagicMock

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name

sys.path.insert(0, os.path.dirname(__file__))

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from app.config import Settings
from app.database import init_db
from app.main import app
from app.services.aws_client import AWSClientManager, check_aws_health
from app.services.aws_readiness import get_aws_readiness_status
from app.services.sms_simulator import init_demo_tables


def _make_settings(**overrides) -> Settings:
    cfg = Settings()
    cfg.AWS_ENABLED = overrides.get("AWS_ENABLED", False)
    cfg.AWS_REGION = overrides.get("AWS_REGION", "ap-south-1")
    cfg.AWS_ACCESS_KEY_ID = overrides.get("AWS_ACCESS_KEY_ID", "")
    cfg.AWS_SECRET_ACCESS_KEY = overrides.get("AWS_SECRET_ACCESS_KEY", "")
    cfg.AWS_SESSION_TOKEN = overrides.get("AWS_SESSION_TOKEN", "")
    cfg.DYNAMODB_TABLE_JOURNEYS = overrides.get("DYNAMODB_TABLE_JOURNEYS", "FogJourneys")
    cfg.DYNAMODB_TABLE_TRAIN_UPDATES = overrides.get("DYNAMODB_TABLE_TRAIN_UPDATES", "FogTrainUpdates")
    cfg.DYNAMODB_TABLE_RISK_ASSESSMENTS = overrides.get("DYNAMODB_TABLE_RISK_ASSESSMENTS", "FogRiskAssessments")
    cfg.DYNAMODB_TABLE_ALERT_RECORDS = overrides.get("DYNAMODB_TABLE_ALERT_RECORDS", "FogAlertRecords")
    cfg.SNS_TOPIC_NAME = overrides.get("SNS_TOPIC_NAME", "fog-mode-alerts")
    cfg.SNS_TOPIC_ARN = overrides.get("SNS_TOPIC_ARN", "")
    return cfg


def test_default_aws_config_and_tables():
    cfg = _make_settings()
    assert cfg.AWS_ENABLED is False
    assert cfg.AWS_REGION == "ap-south-1"
    assert cfg.AWS_ACCESS_KEY_ID == ""
    assert cfg.AWS_SECRET_ACCESS_KEY == ""
    assert cfg.SNS_TOPIC_NAME == "fog-mode-alerts"
    assert cfg.dynamodb_tables == {
        "journeys": "FogJourneys",
        "train_updates": "FogTrainUpdates",
        "risk_assessments": "FogRiskAssessments",
        "alert_records": "FogAlertRecords",
    }


def test_disabled_aws_returns_none_clients_and_safe_health():
    cfg = _make_settings(AWS_ENABLED=False)
    mgr = AWSClientManager(cfg)
    assert mgr.get_session() is None
    assert mgr.get_dynamodb_client() is None
    assert mgr.get_dynamodb_resource() is None
    assert mgr.get_sns_client() is None

    health = check_aws_health(manager=mgr, cfg=cfg)
    assert health["enabled"] is False
    assert health["connected"] is False
    assert health["status"] == "disabled"
    assert health["local_fallback"] is True
    assert set(health["dynamodb"]["tables"].keys()) == {
        "journeys",
        "train_updates",
        "risk_assessments",
        "alert_records",
    }


def test_enabled_aws_without_credentials_never_fakes_connection(monkeypatch):
    for var in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "AWS_PROFILE", "AWS_SHARED_CREDENTIALS_FILE"):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("AWS_EC2_METADATA_DISABLED", "true")

    cfg = _make_settings(AWS_ENABLED=True)
    mgr = AWSClientManager(cfg)
    monkeypatch.setattr(mgr, "has_credentials", lambda: False)

    assert mgr.get_dynamodb_client() is None
    assert mgr.get_sns_client() is None

    health = check_aws_health(manager=mgr, cfg=cfg)
    assert health["enabled"] is True
    assert health["connected"] is False
    assert health["status"] == "credentials_unavailable"
    assert health["local_fallback"] is True


def test_enabled_aws_connected_when_sts_dynamodb_sns_ready(monkeypatch):
    cfg = _make_settings(
        AWS_ENABLED=True,
        AWS_ACCESS_KEY_ID="AKIAEXAMPLETEST",
        AWS_SECRET_ACCESS_KEY="secret-example-test",
        SNS_TOPIC_ARN="arn:aws:sns:ap-south-1:123456789012:fog-mode-alerts",
    )
    mgr = AWSClientManager(cfg)

    sts_mock = MagicMock()
    sts_mock.get_caller_identity.return_value = {"Account": "123456789012"}

    ddb_mock = MagicMock()
    ddb_mock.describe_table.return_value = {"Table": {"TableStatus": "ACTIVE"}}

    sns_mock = MagicMock()
    sns_mock.get_topic_attributes.return_value = {"Attributes": {"TopicArn": cfg.SNS_TOPIC_ARN}}

    monkeypatch.setattr(mgr, "has_credentials", lambda: True)
    monkeypatch.setattr(mgr, "get_sts_client", lambda: sts_mock)
    monkeypatch.setattr(mgr, "get_dynamodb_client", lambda: ddb_mock)
    monkeypatch.setattr(mgr, "get_sns_client", lambda: sns_mock)

    health = check_aws_health(manager=mgr, cfg=cfg)
    assert health["enabled"] is True
    assert health["connected"] is True
    assert health["status"] == "connected"
    assert health["local_fallback"] is False
    assert health["dynamodb"]["ready"] is True
    assert health["sns"]["ready"] is True
    assert ddb_mock.describe_table.call_count == 4


def test_enabled_aws_degraded_when_table_missing_or_sns_unconfigured(monkeypatch):
    cfg = _make_settings(
        AWS_ENABLED=True,
        AWS_ACCESS_KEY_ID="AKIAEXAMPLETEST",
        AWS_SECRET_ACCESS_KEY="secret-example-test",
        SNS_TOPIC_ARN="",
    )
    mgr = AWSClientManager(cfg)

    sts_mock = MagicMock()
    sts_mock.get_caller_identity.return_value = {"Account": "123456789012"}

    def _describe_table(TableName: str):
        if TableName == "FogAlertRecords":
            raise ClientError(
                {"Error": {"Code": "ResourceNotFoundException", "Message": "Requested resource not found"}},
                "DescribeTable",
            )
        return {"Table": {"TableStatus": "ACTIVE"}}

    ddb_mock = MagicMock()
    ddb_mock.describe_table.side_effect = _describe_table

    monkeypatch.setattr(mgr, "has_credentials", lambda: True)
    monkeypatch.setattr(mgr, "get_sts_client", lambda: sts_mock)
    monkeypatch.setattr(mgr, "get_dynamodb_client", lambda: ddb_mock)
    monkeypatch.setattr(mgr, "get_sns_client", lambda: MagicMock())

    health = check_aws_health(manager=mgr, cfg=cfg)
    assert health["connected"] is True
    assert health["status"] == "degraded"
    assert health["local_fallback"] is True
    assert health["dynamodb"]["ready"] is False
    assert health["dynamodb"]["tables"]["alert_records"]["ready"] is False
    assert health["sns"]["status"] == "arn_not_configured"


def test_endpoints_and_no_secret_leakage():
    init_db()
    init_demo_tables()
    client = TestClient(app)

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"
    assert "aws_enabled" in r_health.json()

    r_aws_health = client.get("/api/aws/health")
    assert r_aws_health.status_code == 200
    payload = r_aws_health.json()
    assert payload["enabled"] is False
    assert payload["local_fallback"] is True

    r_demo_status = client.get("/api/demo/aws-status")
    assert r_demo_status.status_code == 200
    demo_payload = r_demo_status.json()
    assert demo_payload["local_mode"] is True
    assert "dynamodb_journeys" in demo_payload["services"]
    assert "sns_notifications" in demo_payload["services"]

    serialized = json.dumps({"health": payload, "demo": demo_payload})
    assert "AWS_SECRET_ACCESS_KEY" not in serialized
    assert "AWS_ACCESS_KEY_ID" not in serialized

    # Verify local SQLite demo reset still works cleanly
    r_reset = client.post("/api/demo/reset")
    assert r_reset.status_code == 200
    assert r_reset.json()["state"]["risk"]["risk_level"] == "HIGH"
