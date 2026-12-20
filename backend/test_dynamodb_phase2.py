"""Phase 2 unit tests: DynamoDB service operations with mocked boto3 responses."""

from decimal import Decimal
import os
import sys
import tempfile
from typing import Any, Dict
from unittest.mock import MagicMock

import pytest
from botocore.exceptions import ClientError

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name

sys.path.insert(0, os.path.dirname(__file__))

from app.config import Settings
from app.database import fetch_state, init_db
from app.services.aws_client import AWSClientManager
from app.services.dynamodb_service import DynamoDBService, OwnershipError


def _make_settings(aws_enabled: bool = True) -> Settings:
    cfg = Settings()
    cfg.AWS_ENABLED = aws_enabled
    cfg.AWS_REGION = "ap-south-1"
    cfg.DYNAMODB_TABLE_JOURNEYS = "FogJourneys"
    cfg.DYNAMODB_TABLE_TRAIN_UPDATES = "FogTrainUpdates"
    cfg.DYNAMODB_TABLE_RISK_ASSESSMENTS = "FogRiskAssessments"
    cfg.DYNAMODB_TABLE_ALERT_RECORDS = "FogAlertRecords"
    return cfg


def _cond_failed() -> ClientError:
    return ClientError(
        {"Error": {"Code": "ConditionalCheckFailedException", "Message": "Condition failed"}},
        "PutItem",
    )


def _service_with_mock_tables(tables: Dict[str, MagicMock], aws_enabled: bool = True) -> DynamoDBService:
    cfg = _make_settings(aws_enabled=aws_enabled)
    mgr = AWSClientManager(cfg)
    ddb_resource = MagicMock()
    ddb_resource.Table.side_effect = lambda name: tables[name]
    mgr.get_dynamodb_resource = lambda: ddb_resource  # type: ignore[method-assign]
    return DynamoDBService(manager=mgr, cfg=cfg)


def test_journeys_crud_queries_and_ownership():
    j_table = MagicMock()
    stored: Dict[str, Any] = {}

    def put_item(Item, ConditionExpression=None):
        jid = Item["journey_id"]
        if ConditionExpression and jid in stored:
            raise _cond_failed()
        stored[jid] = Item
        return {}

    def get_item(Key):
        item = stored.get(Key["journey_id"])
        return {"Item": item} if item else {}

    def update_item(Key, UpdateExpression, ExpressionAttributeNames, ExpressionAttributeValues, ConditionExpression, ReturnValues):
        item = stored.get(Key["journey_id"])
        if not item or item["passenger_id"] != ExpressionAttributeValues[":pid"]:
            raise _cond_failed()
        if ":expected_version" in ExpressionAttributeValues and item["version"] != ExpressionAttributeValues[":expected_version"]:
            raise _cond_failed()
        item["monitoring_status"] = ExpressionAttributeValues.get(":monitoring_status", item["monitoring_status"])
        item["next_check_at"] = ExpressionAttributeValues.get(":next_check_at", item["next_check_at"])
        item["legs"] = ExpressionAttributeValues.get(":legs", item["legs"])
        item["version"] = item["version"] + 1
        return {"Attributes": item}

    j_table.put_item.side_effect = put_item
    j_table.get_item.side_effect = get_item
    j_table.update_item.side_effect = update_item
    j_table.query.side_effect = lambda **kwargs: {"Items": list(stored.values())}

    svc = _service_with_mock_tables({"FogJourneys": j_table})
    legs = [
        {"leg_order": 1, "train_number": "FM101", "origin": "Chennai", "destination": "Mumbai", "delay_minutes": 0},
        {"leg_order": 2, "train_number": "FM202", "origin": "Mumbai", "destination": "Delhi", "delay_minutes": 0},
    ]

    # Create + idempotency
    res1 = svc.create_journey(
        passenger_id="user_42",
        title="Chennai -> Mumbai -> Delhi",
        legs=legs,
        journey_id="j_100",
        monitoring_status="ACTIVE",
        next_check_at="2026-12-20T16:00:00+00:00",
    )
    assert res1["ok"] is True and res1["created"] is True
    assert len(res1["item"]["legs"]) == 2

    res_dup = svc.create_journey(passenger_id="user_42", title="Dup", legs=legs, journey_id="j_100")
    assert res_dup["ok"] is True and res_dup["created"] is False and res_dup["idempotent_hit"] is True

    # Ownership check on read
    got = svc.get_journey("j_100", passenger_id="user_42")
    assert got["found"] is True
    with pytest.raises(OwnershipError):
        svc.get_journey("j_100", passenger_id="attacker_99")

    # Ownership check + update
    with pytest.raises(OwnershipError):
        svc.update_journey("j_100", passenger_id="attacker_99", monitoring_status="PAUSED")

    upd = svc.update_journey(
        "j_100",
        passenger_id="user_42",
        monitoring_status="PAUSED",
        next_check_at="2026-12-20T16:15:00+00:00",
        expected_version=1,
    )
    assert upd["ok"] is True
    assert upd["item"]["monitoring_status"] == "PAUSED"
    assert upd["item"]["version"] == 2

    # Version conflict
    conflict = svc.update_journey("j_100", passenger_id="user_42", monitoring_status="ACTIVE", expected_version=1)
    assert conflict["ok"] is False and conflict["conflict"] is True

    # GSI queries
    by_p = svc.query_journeys_by_passenger("user_42")
    assert by_p["ok"] is True and len(by_p["items"]) == 1
    due = svc.query_due_monitored_journeys(as_of_iso="2026-12-20T16:30:00+00:00")
    assert due["ok"] is True and len(due["items"]) == 1


def test_train_updates_decimal_conversion_and_idempotency():
    u_table = MagicMock()
    stored: Dict[tuple, Any] = {}

    def put_item(Item, ConditionExpression=None):
        key = (Item["train_number"], Item["observed_at"])
        if ConditionExpression and key in stored:
            raise _cond_failed()
        assert isinstance(Item["confidence"], Decimal)
        stored[key] = Item
        return {}

    u_table.put_item.side_effect = put_item
    u_table.get_item.side_effect = lambda Key: {"Item": stored.get((Key["train_number"], Key["observed_at"]))}
    u_table.query.side_effect = lambda **kwargs: {"Items": list(stored.values())}

    svc = _service_with_mock_tables({"FogTrainUpdates": u_table})
    obs = "2026-12-20T15:00:00+00:00"
    res = svc.record_train_update(
        train_number="FM101",
        delay_minutes=30,
        estimated_arrival="6:00 PM",
        departure="12:00 PM",
        platform="Platform 4",
        source="live_feed",
        observed_at=obs,
        confidence=0.92,
        journey_id="j_100",
    )
    assert res["ok"] is True and res["created"] is True
    assert res["item"]["confidence"] == 0.92

    # Idempotent duplicate
    dup = svc.record_train_update(
        train_number="FM101",
        delay_minutes=30,
        estimated_arrival="6:00 PM",
        departure="12:00 PM",
        platform="Platform 4",
        source="live_feed",
        observed_at=obs,
        confidence=0.92,
    )
    assert dup["ok"] is True and dup["created"] is False and dup["idempotent_hit"] is True

    got = svc.get_train_update("FM101", obs)
    assert got["found"] is True and got["item"]["delay_minutes"] == 30
    assert len(svc.query_train_updates("FM101")["items"]) == 1
    assert len(svc.query_train_updates_by_journey("j_100")["items"]) == 1


def test_risk_assessments_and_alert_deduplication():
    j_table = MagicMock()
    j_table.get_item.return_value = {"Item": {"journey_id": "j_100", "passenger_id": "user_42"}}

    r_table = MagicMock()
    r_stored: Dict[tuple, Any] = {}

    def r_put(Item, ConditionExpression=None):
        k = (Item["journey_id"], Item["assessed_at"])
        if ConditionExpression and k in r_stored:
            raise _cond_failed()
        r_stored[k] = Item

    r_table.put_item.side_effect = r_put
    r_table.query.side_effect = lambda **kwargs: {"Items": list(r_stored.values())}

    a_table = MagicMock()
    a_stored: Dict[tuple, Any] = {}

    def a_put(Item, ConditionExpression=None):
        k = (Item["journey_id"], Item["dedupe_key"])
        if ConditionExpression and k in a_stored:
            raise _cond_failed()
        a_stored[k] = Item

    def a_update(Key, UpdateExpression, ExpressionAttributeValues, ConditionExpression, ReturnValues):
        k = (Key["journey_id"], Key["dedupe_key"])
        if k not in a_stored:
            raise _cond_failed()
        a_stored[k]["sns_status"] = ExpressionAttributeValues[":sns_status"]
        a_stored[k]["sns_message_id"] = ExpressionAttributeValues.get(":mid")
        return {"Attributes": a_stored[k]}

    a_table.put_item.side_effect = a_put
    a_table.get_item.side_effect = lambda Key: {"Item": a_stored.get((Key["journey_id"], Key["dedupe_key"]))}
    a_table.update_item.side_effect = a_update
    a_table.query.side_effect = lambda **kwargs: {"Items": list(a_stored.values())}

    svc = _service_with_mock_tables(
        {"FogJourneys": j_table, "FogRiskAssessments": r_table, "FogAlertRecords": a_table}
    )

    # Risk assessment
    r1 = svc.record_risk_assessment(
        journey_id="j_100",
        passenger_id="user_42",
        safety_margin_min=-15,
        risk_level="CRITICAL",
        connection_missed=True,
        delay_minutes=30,
        assessed_at="2026-12-20T15:05:00+00:00",
    )
    assert r1["ok"] is True and r1["created"] is True
    assert svc.query_risk_assessments("j_100", passenger_id="user_42")["items"][0]["safety_margin_min"] == -15
    with pytest.raises(OwnershipError):
        svc.query_risk_assessments("j_100", passenger_id="other_user")

    # Alert deduplication + SNS status update
    a1 = svc.create_alert_record(
        journey_id="j_100",
        passenger_id="user_42",
        alert_type="critical_warning",
        dedupe_key="critical_warning:FM101:30",
        title="Critical Connection Warning",
        message="Connection at risk",
        severity="critical",
    )
    assert a1["ok"] is True and a1["created"] is True and a1["deduplicated"] is False

    a_dup = svc.create_alert_record(
        journey_id="j_100",
        passenger_id="user_42",
        alert_type="critical_warning",
        dedupe_key="critical_warning:FM101:30",
        title="Critical Connection Warning",
        message="Connection at risk",
    )
    assert a_dup["ok"] is True and a_dup["created"] is False and a_dup["deduplicated"] is True

    upd = svc.update_alert_sns_status(
        journey_id="j_100",
        dedupe_key="critical_warning:FM101:30",
        sns_status="PUBLISHED",
        sns_message_id="sns-msg-123",
    )
    assert upd["ok"] is True and upd["item"]["sns_status"] == "PUBLISHED"
    assert len(svc.query_alert_records("j_100", passenger_id="user_42")["items"]) == 1
    assert len(svc.query_alerts_by_passenger("user_42")["items"]) == 1


def test_aws_failure_and_disabled_preserve_sqlite():
    init_db()
    before = fetch_state()

    # Disabled mode
    disabled_svc = _service_with_mock_tables({}, aws_enabled=False)
    res_off = disabled_svc.create_journey("user_1", "Test", [])
    assert res_off["ok"] is False and res_off["fallback"] == "sqlite"

    # Simulated AWS outage
    broken_table = MagicMock()
    broken_table.put_item.side_effect = ClientError(
        {"Error": {"Code": "InternalServerError", "Message": "DynamoDB temporary error"}},
        "PutItem",
    )
    broken_svc = _service_with_mock_tables({"FogJourneys": broken_table}, aws_enabled=True)
    res_err = broken_svc.create_journey("user_1", "Test", [])
    assert res_err["ok"] is False and res_err["fallback"] == "sqlite"

    after = fetch_state()
    assert after["passenger_name"] == before["passenger_name"]
    assert after["first_train_delay_min"] == before["first_train_delay_min"]
