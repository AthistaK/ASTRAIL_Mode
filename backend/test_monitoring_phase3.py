"""Phase 3 tests: automated background journey monitoring worker."""

from datetime import datetime, timedelta, timezone
import os
import sys
import tempfile
from typing import Any, Dict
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
from app.services.aws_client import AWSClientManager
from app.services.dynamodb_service import DynamoDBService
from app.services.monitoring_worker import (
    MonitoringWorker,
    compute_next_check,
    is_stale_train_update,
)
from app.services.sms_simulator import init_demo_tables


def _make_settings(**overrides) -> Settings:
    cfg = Settings()
    cfg.AWS_ENABLED = overrides.get("AWS_ENABLED", True)
    cfg.MONITOR_ENABLED = overrides.get("MONITOR_ENABLED", True)
    cfg.MONITOR_POLL_INTERVAL_SEC = overrides.get("MONITOR_POLL_INTERVAL_SEC", 15)
    cfg.MONITOR_LOCK_TTL_SEC = overrides.get("MONITOR_LOCK_TTL_SEC", 60)
    cfg.MONITOR_INTERVAL_LOW_SEC = overrides.get("MONITOR_INTERVAL_LOW_SEC", 900)
    cfg.MONITOR_INTERVAL_MEDIUM_SEC = overrides.get("MONITOR_INTERVAL_MEDIUM_SEC", 300)
    cfg.MONITOR_INTERVAL_HIGH_SEC = overrides.get("MONITOR_INTERVAL_HIGH_SEC", 60)
    cfg.MONITOR_INTERVAL_CRITICAL_SEC = overrides.get("MONITOR_INTERVAL_CRITICAL_SEC", 0)
    cfg.MONITOR_STALE_UPDATE_MAX_AGE_SEC = overrides.get("MONITOR_STALE_UPDATE_MAX_AGE_SEC", 3600)
    return cfg


def test_dynamic_risk_scheduling_and_configurable_intervals():
    cfg = _make_settings(
        MONITOR_INTERVAL_LOW_SEC=900,
        MONITOR_INTERVAL_MEDIUM_SEC=300,
        MONITOR_INTERVAL_HIGH_SEC=60,
        MONITOR_INTERVAL_CRITICAL_SEC=0,
    )
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    low = compute_next_check("LOW", cfg, now_dt=now)
    assert low["monitoring_status"] == "ACTIVE"
    assert low["interval_seconds"] == 900
    assert low["next_check_at"] == (now + timedelta(minutes=15)).isoformat()

    med = compute_next_check("MEDIUM", cfg, now_dt=now)
    assert med["interval_seconds"] == 300
    assert med["next_check_at"] == (now + timedelta(minutes=5)).isoformat()

    high = compute_next_check("HIGH", cfg, now_dt=now)
    assert high["interval_seconds"] == 60
    assert high["next_check_at"] == (now + timedelta(minutes=1)).isoformat()

    crit = compute_next_check("CRITICAL", cfg, now_dt=now)
    assert crit["interval_seconds"] == 0
    assert crit["next_check_at"] == now.isoformat()

    done = compute_next_check("LOW", cfg, now_dt=now, completed=True)
    assert done["monitoring_status"] == "COMPLETED"


def test_stale_train_update_rejection():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    recent = (now - timedelta(minutes=2)).isoformat()
    older = (now - timedelta(minutes=10)).isoformat()
    too_old = (now - timedelta(hours=3)).isoformat()

    assert is_stale_train_update(None, None, 3600, now_dt=now) is True
    assert is_stale_train_update("not-a-timestamp", None, 3600, now_dt=now) is True
    assert is_stale_train_update(too_old, None, 3600, now_dt=now) is True
    assert is_stale_train_update(older, recent, 3600, now_dt=now) is True
    assert is_stale_train_update(recent, recent, 3600, now_dt=now) is True
    assert is_stale_train_update(recent, older, 3600, now_dt=now) is False


def test_duplicate_worker_lock_prevention_and_restart_recovery():
    cfg = _make_settings()
    mgr = AWSClientManager(cfg)
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    # Simulated DynamoDB store for FogJourneys
    journeys: Dict[str, Dict[str, Any]] = {
        "j_overdue": {
            "journey_id": "j_overdue",
            "passenger_id": "user_1",
            "title": "Madurai -> Chennai -> Bengaluru",
            "monitoring_status": "ACTIVE",
            "next_check_at": (now - timedelta(minutes=10)).isoformat(),  # overdue from restart
            "lock_owner": "crashed-worker",
            "lock_expires_at": (now - timedelta(minutes=2)).isoformat(),  # expired lock
            "version": 1,
            "legs": [
                {
                    "leg_order": 1,
                    "train_number": "12636",
                    "train_name": "Vaigai Express",
                    "origin": "Madurai",
                    "destination": "Chennai",
                    "scheduled_departure": "1:00 PM",
                    "scheduled_arrival": "5:30 PM",
                    "departure_min": 780,
                    "arrival_min": 1050,
                    "delay_minutes": 0,
                    "platform": "Platform 3",
                    "platform_verified": True,
                    "transfer_min_required": 5,
                    "boarding_cutoff_min": 5,
                },
                {
                    "leg_order": 2,
                    "train_number": "12028",
                    "train_name": "Shatabdi Express",
                    "origin": "Chennai",
                    "destination": "Bengaluru",
                    "scheduled_departure": "6:20 PM",
                    "scheduled_arrival": "11:00 PM",
                    "departure_min": 1100,
                    "arrival_min": 1380,
                    "delay_minutes": 0,
                    "platform": "Platform 3",
                    "platform_verified": True,
                    "transfer_min_required": 5,
                    "boarding_cutoff_min": 5,
                },
            ],
        }
    }

    j_table = MagicMock()
    u_table = MagicMock()
    r_table = MagicMock()
    a_table = MagicMock()

    def query_due(**kwargs):
        cutoff = kwargs["ExpressionAttributeValues"][":cutoff"]
        due = [
            j
            for j in journeys.values()
            if j["monitoring_status"] == "ACTIVE" and j["next_check_at"] <= cutoff
        ]
        return {"Items": due}

    def get_journey(Key):
        item = journeys.get(Key["journey_id"])
        return {"Item": item} if item else {}

    def update_journey(**kwargs):
        jid = kwargs["Key"]["journey_id"]
        item = journeys.get(jid)
        cond = kwargs.get("ConditionExpression", "")
        vals = kwargs["ExpressionAttributeValues"]
        # Lock acquisition
        if "#lo = :wid" in kwargs["UpdateExpression"]:
            now_s = vals[":now"]
            lo = item.get("lock_owner", "")
            le = item.get("lock_expires_at", "")
            if item["monitoring_status"] != "ACTIVE" or (lo and le > now_s):
                raise ClientError({"Error": {"Code": "ConditionalCheckFailedException", "Message": "Locked"}}, "UpdateItem")
            item["lock_owner"] = vals[":wid"]
            item["lock_expires_at"] = vals[":exp"]
            return {"Attributes": item}
        # Lock release
        if ":empty" in vals and item.get("lock_owner") == vals[":wid"]:
            item["lock_owner"] = ""
            item["lock_expires_at"] = ""
            return {"Attributes": item}
        # Journey update
        if "passenger_id = :pid" in cond or "#pid = :pid" in cond:
            if item["passenger_id"] != vals[":pid"]:
                raise ClientError({"Error": {"Code": "ConditionalCheckFailedException", "Message": "Owner"}}, "UpdateItem")
        if ":legs" in vals:
            item["legs"] = vals[":legs"]
        if ":monitoring_status" in vals:
            item["monitoring_status"] = vals[":monitoring_status"]
        if ":next_check_at" in vals:
            item["next_check_at"] = vals[":next_check_at"]
        if ":last_checked_at" in vals:
            item["last_checked_at"] = vals[":last_checked_at"]
        return {"Attributes": item}

    j_table.query.side_effect = query_due
    j_table.get_item.side_effect = get_journey
    j_table.update_item.side_effect = update_journey
    u_table.query.return_value = {"Items": []}
    u_table.put_item.return_value = {}
    r_table.query.return_value = {"Items": []}
    r_table.put_item.return_value = {}
    a_table.query.return_value = {"Items": []}
    a_table.put_item.return_value = {}

    ddb_resource = MagicMock()
    table_map = {
        "FogJourneys": j_table,
        "FogTrainUpdates": u_table,
        "FogRiskAssessments": r_table,
        "FogAlertRecords": a_table,
    }
    ddb_resource.Table.side_effect = lambda name: table_map[name]
    mgr.get_dynamodb_resource = lambda: ddb_resource  # type: ignore[method-assign]

    ddb = DynamoDBService(manager=mgr, cfg=cfg)

    def fresh_fetcher(train_num, leg, _ddb, _is_demo):
        if train_num == "12636":
            return {
                "train_number": "12636",
                "delay_minutes": 35,
                "estimated_arrival": "6:05 PM",
                "departure": "1:00 PM",
                "platform": "Platform 3",
                "source": "simulator",
                "observed_at": (now - timedelta(seconds=30)).isoformat(),
                "confidence": 0.95,
            }
        return None

    worker_a = MonitoringWorker(ddb=ddb, cfg=cfg, update_fetcher=fresh_fetcher, worker_id="worker-a")
    result_a = worker_a.run_cycle(now_dt=now)
    assert result_a["ok"] is True
    assert result_a["processed"] == 1
    # 50 min original buffer - 35 min delay = 15 min -> MEDIUM risk -> +5 min next check
    assert journeys["j_overdue"]["last_checked_at"] == now.isoformat()
    assert journeys["j_overdue"]["next_check_at"] == (now + timedelta(minutes=5)).isoformat()
    assert journeys["j_overdue"]["lock_owner"] == ""

    # Duplicate worker prevention: simulate active lock held by worker-a
    journeys["j_overdue"]["next_check_at"] = (now - timedelta(seconds=5)).isoformat()
    journeys["j_overdue"]["lock_owner"] = "worker-a"
    journeys["j_overdue"]["lock_expires_at"] = (now + timedelta(seconds=45)).isoformat()

    worker_b = MonitoringWorker(ddb=ddb, cfg=cfg, update_fetcher=fresh_fetcher, worker_id="worker-b")
    result_b = worker_b.run_cycle(now_dt=now)
    assert result_b["ok"] is True
    assert result_b["processed"] == 0
    assert result_b["skipped_locked"] == 1


def test_monitoring_failure_does_not_crash_worker():
    cfg = _make_settings()
    bad_ddb = MagicMock(spec=DynamoDBService)
    bad_ddb.query_due_monitored_journeys.side_effect = RuntimeError("Simulated DynamoDB outage")

    worker = MonitoringWorker(ddb=bad_ddb, cfg=cfg, worker_id="worker-err")
    res = worker.run_cycle()
    assert res["ok"] is False
    assert "Simulated DynamoDB outage" in res["error"]
    assert worker.errors_count == 1
    assert worker.last_error == "Simulated DynamoDB outage"


def test_fastapi_monitoring_status_and_journey_fields():
    init_db()
    init_demo_tables()
    with TestClient(app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert "monitoring_running" in r_health.json()

        r_mon = client.get("/api/monitoring/status")
        assert r_mon.status_code == 200
        mon = r_mon.json()
        assert "worker_id" in mon
        assert "intervals_sec" in mon
        assert mon["intervals_sec"]["LOW"] == 900
        assert "host_sleep_note" in mon

        r_journeys = client.get("/api/v2/journeys")
        assert r_journeys.status_code == 200
        j0 = r_journeys.json()["journeys"][0]
        assert "monitoring_status" in j0
        assert "last_checked_at" in j0
        assert "next_check_at" in j0
