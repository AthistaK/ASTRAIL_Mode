"""Phase 4 unit tests: reliable connection risk assessment, transitions, and alert policy."""

from datetime import datetime, timedelta, timezone
import os
import sys
import tempfile
from unittest.mock import MagicMock

tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
tmp_db.close()
os.environ["FOG_MODE_DB_PATH"] = tmp_db.name

sys.path.insert(0, os.path.dirname(__file__))

from app.config import Settings
from app.services.aws_client import AWSClientManager
from app.services.dynamodb_service import DynamoDBService
from app.services.risk_assessment_service import (
    assess_connection_reliability,
    detect_risk_transition,
    evaluate_alert_policy,
    persist_assessment_and_apply_policy,
)


def _cfg(**overrides) -> Settings:
    cfg = Settings()
    cfg.AWS_ENABLED = True
    cfg.RISK_SAFETY_MARGIN_LOW_MIN = overrides.get("RISK_SAFETY_MARGIN_LOW_MIN", 15)
    cfg.RISK_SAFETY_MARGIN_MEDIUM_MIN = overrides.get("RISK_SAFETY_MARGIN_MEDIUM_MIN", 5)
    cfg.RISK_SAFETY_MARGIN_HIGH_MIN = overrides.get("RISK_SAFETY_MARGIN_HIGH_MIN", 0)
    cfg.RISK_DEFAULT_TRANSFER_MIN = overrides.get("RISK_DEFAULT_TRANSFER_MIN", 15)
    cfg.RISK_DEFAULT_BOARDING_CUTOFF_MIN = overrides.get("RISK_DEFAULT_BOARDING_CUTOFF_MIN", 5)
    cfg.RISK_PLATFORM_CHANGE_EXTRA_MIN = overrides.get("RISK_PLATFORM_CHANGE_EXTRA_MIN", 5)
    cfg.RISK_UNVERIFIED_PLATFORM_EXTRA_MIN = overrides.get("RISK_UNVERIFIED_PLATFORM_EXTRA_MIN", 5)
    cfg.RISK_MIN_CONFIDENCE_THRESHOLD = overrides.get("RISK_MIN_CONFIDENCE_THRESHOLD", 0.5)
    cfg.MONITOR_STALE_UPDATE_MAX_AGE_SEC = overrides.get("MONITOR_STALE_UPDATE_MAX_AGE_SEC", 3600)
    cfg.ALERT_COOLDOWN_SECONDS = overrides.get("ALERT_COOLDOWN_SECONDS", 300)
    return cfg


def _base_legs(now: datetime):
    obs = (now - timedelta(minutes=1)).isoformat()
    leg_a = {
        "train_number": "12636",
        "origin": "Madurai",
        "destination": "Chennai",
        "scheduled_arrival": "5:30 PM",
        "arrival_min": 1050,
        "delay_minutes": 0,
        "platform": "Platform 4",
        "platform_verified": True,
        "transfer_min_required": 15,
        "last_observed_at": obs,
        "update_source": "live_feed",
        "confidence": 0.95,
    }
    leg_b = {
        "train_number": "12028",
        "origin": "Chennai",
        "destination": "Bengaluru",
        "scheduled_departure": "6:20 PM",
        "departure_min": 1100,
        "delay_minutes": 0,
        "platform": "Platform 4",
        "platform_verified": True,
        "boarding_cutoff_min": 5,
    }
    return leg_a, leg_b


def test_normal_connection_low_risk_and_platform_math():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    leg_a, leg_b = _base_legs(now)
    res = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    # remaining_buffer = 1100 - 1050 = 50; required = 15 + 5 + 0 = 20; safety_margin = 30
    assert res["risk_level"] == "LOW"
    assert res["remaining_buffer_min"] == 50
    assert res["required_transfer_time_min"] == 20
    assert res["safety_margin_min"] == 30
    assert res["reasons"]

    # Unverified platform adds conservative +5 min -> required = 25, safety_margin = 25
    leg_a["platform_verified"] = False
    res_unv = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert res_unv["required_transfer_time_min"] == 25
    assert res_unv["safety_margin_min"] == 25
    assert any("conservative" in r.lower() for r in res_unv["reasons"])

    # Verified platform change (P4 -> P8) adds +5 min -> required = 25
    leg_a["platform_verified"] = True
    leg_b["platform"] = "Platform 8"
    res_chg = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert res_chg["required_transfer_time_min"] == 25
    assert any("platform change" in r.lower() for r in res_chg["reasons"])


def test_delayed_and_revised_arrival_transitions():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    leg_a, leg_b = _base_legs(now)

    # 20 min delay -> remaining = 30, required = 20, margin = 10 -> MEDIUM
    leg_a["delay_minutes"] = 20
    med = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert med["risk_level"] == "MEDIUM"
    assert med["safety_margin_min"] == 10

    # 28 min delay -> remaining = 22, required = 20, margin = 2 -> HIGH
    leg_a["delay_minutes"] = 28
    high = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert high["risk_level"] == "HIGH"
    assert high["safety_margin_min"] == 2

    # 35 min delay -> remaining = 15, required = 20, margin = -5 -> CRITICAL
    leg_a["delay_minutes"] = 35
    crit = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert crit["risk_level"] == "CRITICAL"
    assert crit["safety_margin_min"] == -5

    # Revised estimated arrival (6:05 PM = 1085) when delay_minutes=35 agrees -> CRITICAL
    leg_a["revised_estimated_arrival_min"] = 1085
    crit_rev = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert crit_rev["risk_level"] == "CRITICAL"


def test_cancelled_stale_missing_and_conflicting_data():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    # Cancelled -> CRITICAL regardless of buffer
    leg_a, leg_b = _base_legs(now)
    leg_b["is_cancelled"] = True
    canc = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert canc["risk_level"] == "CRITICAL"
    assert canc["is_cancelled"] is True

    # Stale update -> UNKNOWN (never treated as LOW/on-time)
    leg_a, leg_b = _base_legs(now)
    leg_a["last_observed_at"] = (now - timedelta(hours=3)).isoformat()
    stale = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert stale["risk_level"] == "UNKNOWN"
    assert stale["data_quality"]["stale"] is True

    # Missing delay -> UNKNOWN
    leg_a, leg_b = _base_legs(now)
    leg_a["delay_minutes"] = None
    miss = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert miss["risk_level"] == "UNKNOWN"
    assert miss["data_quality"]["missing"] is True

    # Missing schedule time -> UNKNOWN
    leg_a, leg_b = _base_legs(now)
    leg_a.pop("arrival_min")
    leg_a["scheduled_arrival"] = ""
    miss_sched = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert miss_sched["risk_level"] == "UNKNOWN"

    # Conflicting updates -> UNKNOWN
    leg_a, leg_b = _base_legs(now)
    conflicts = [{"delay_minutes": 0}, {"delay_minutes": 25}]
    conf = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now, train_updates=conflicts)
    assert conf["risk_level"] == "UNKNOWN"
    assert conf["data_quality"]["conflicting"] is True

    # Low confidence -> UNKNOWN
    leg_a, leg_b = _base_legs(now)
    leg_a["confidence"] = 0.2
    low_conf = assess_connection_reliability(leg_a, leg_b, cfg=_cfg(), now_dt=now)
    assert low_conf["risk_level"] == "UNKNOWN"
    assert low_conf["data_quality"]["low_confidence"] is True


def test_transitions_and_alert_policy():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    cfg = _cfg(ALERT_COOLDOWN_SECONDS=300)

    # Transition checks
    esc = detect_risk_transition("LOW", "HIGH")
    assert esc["transition"] == "escalated" and esc["became_more_dangerous"] is True

    rec = detect_risk_transition("HIGH", "LOW")
    assert rec["transition"] == "recovered" and rec["became_safer"] is True

    deg = detect_risk_transition("LOW", "UNKNOWN")
    assert deg["transition"] == "degraded_confidence" and deg["became_more_dangerous"] is False

    # Stale update rejected by alert policy
    leg_a, leg_b = _base_legs(now)
    leg_a["last_observed_at"] = (now - timedelta(hours=2)).isoformat()
    stale_assess = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)
    stale_pol = evaluate_alert_policy("j1", "u1", stale_assess, esc, cfg=cfg, now_dt=now)
    assert stale_pol["should_alert"] is False
    assert stale_pol["policy_reason"] == "stale_update_rejected"

    # Fresh escalation triggers alert and bypasses cooldown
    leg_a, leg_b = _base_legs(now)
    leg_a["delay_minutes"] = 28
    high_assess = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)
    esc_pol = evaluate_alert_policy("j1", "u1", high_assess, esc, cfg=cfg, now_dt=now)
    assert esc_pol["should_alert"] is True
    assert esc_pol["alert_type"] == "risk_escalated"

    # Exact duplicate suppressed by deduplication
    dup_pol = evaluate_alert_policy(
        "j1",
        "u1",
        high_assess,
        esc,
        recent_alerts=[{"dedupe_key": esc_pol["dedupe_key"], "alert_type": "risk_escalated", "created_at": now.isoformat()}],
        cfg=cfg,
        now_dt=now,
    )
    assert dup_pol["should_alert"] is False and dup_pol["policy_reason"] == "deduplicated"

    # Recovery notification suppressed during cooldown, allowed after cooldown
    leg_a["delay_minutes"] = 0
    low_assess = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)
    cool_pol = evaluate_alert_policy(
        "j1",
        "u1",
        low_assess,
        rec,
        recent_alerts=[{"dedupe_key": "other", "alert_type": "recovery_update", "created_at": (now - timedelta(seconds=60)).isoformat()}],
        cfg=cfg,
        now_dt=now,
    )
    assert cool_pol["should_alert"] is False and cool_pol["policy_reason"] == "cooldown_active"

    rec_pol = evaluate_alert_policy("j1", "u1", low_assess, rec, recent_alerts=[], cfg=cfg, now_dt=now)
    assert rec_pol["should_alert"] is True and rec_pol["alert_type"] == "recovery_update"

    # Cancellation override bypasses cooldown even if recent alert exists
    leg_b["is_cancelled"] = True
    canc_assess = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)
    canc_pol = evaluate_alert_policy(
        "j1",
        "u1",
        canc_assess,
        detect_risk_transition("LOW", "CRITICAL"),
        recent_alerts=[{"dedupe_key": "other", "alert_type": "cancellation", "created_at": now.isoformat()}],
        cfg=cfg,
        now_dt=now,
    )
    assert canc_pol["should_alert"] is True and canc_pol["policy_reason"] == "cancellation_override"


def test_persist_assessment_and_apply_policy_saves_to_dynamodb():
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    cfg = _cfg()
    mgr = AWSClientManager(cfg)

    r_table = MagicMock()
    r_table.query.return_value = {"Items": [{"risk_level": "LOW"}]}
    r_table.put_item.return_value = {}

    a_table = MagicMock()
    a_table.query.return_value = {"Items": []}
    a_table.put_item.return_value = {}

    ddb_resource = MagicMock()
    ddb_resource.Table.side_effect = lambda name: {"FogRiskAssessments": r_table, "FogAlertRecords": a_table}[name]
    mgr.get_dynamodb_resource = lambda: ddb_resource  # type: ignore[method-assign]
    ddb = DynamoDBService(manager=mgr, cfg=cfg)

    leg_a, leg_b = _base_legs(now)
    leg_a["delay_minutes"] = 35
    assessment = assess_connection_reliability(leg_a, leg_b, cfg=cfg, now_dt=now)
    out = persist_assessment_and_apply_policy("j_1", "u_1", assessment, ddb=ddb, cfg=cfg, now_dt=now)

    assert r_table.put_item.call_count == 1
    assert a_table.put_item.call_count == 1
    assert out["transition"]["transition"] == "escalated"
    assert out["policy"]["alert_type"] == "critical_warning"
