"""Phase 4: Reliable train connection risk assessment, transition detection, and alert policy.

Reuses timing/parsing helpers from risk_engine.py while adding:
  - Explicit safety_margin = remaining_buffer - required_transfer_time
  - Conservative transfer time when platform info is unavailable/unverified
  - Five risk states: LOW, MEDIUM, HIGH, CRITICAL, UNKNOWN
  - Update freshness, source reliability, confidence, and conflict checks
  - Risk transition detection (escalated / recovered / unchanged / degraded_confidence)
  - Alert policy (escalation, deduplication, cooldown, cancellation override,
    stale update rejection, and recovery notifications)
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.config import Settings, settings as default_settings
from app.services.dynamodb_service import DynamoDBService, dynamodb_service
from app.services.journey_service import format_time_12h
from app.services.risk_engine import is_valid_time_string, parse_time_to_min
from app.services.sns_notification_service import (
    SNSNotificationService,
    format_sns_alert_payload,
    sns_notification_service,
)

RISK_SEVERITY_RANK: Dict[str, int] = {
    "LOW": 1,
    "MEDIUM": 2,
    "HIGH": 3,
    "CRITICAL": 4,
}

SOURCE_RELIABILITY_MAP: Dict[str, float] = {
    "official_railway": 1.0,
    "live_feed": 0.95,
    "dynamodb_feed": 0.9,
    "demo_simulation": 0.85,
    "simulator": 0.85,
    "provider": 0.8,
    "user_entered": 0.7,
    "stored_schedule": 0.6,
    "manual": 0.6,
    "unknown": 0.3,
}


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts or not isinstance(ts, str):
        return None
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _resolve_minutes(leg: Dict[str, Any], min_key: str, str_key: str) -> Optional[int]:
    if leg.get(min_key) is not None:
        try:
            return int(leg[min_key])
        except (TypeError, ValueError):
            return None
    raw_str = str(leg.get(str_key, "")).strip()
    if is_valid_time_string(raw_str):
        return parse_time_to_min(raw_str)
    return None


def assess_connection_reliability(
    leg_a: Dict[str, Any],
    leg_b: Dict[str, Any],
    cfg: Optional[Settings] = None,
    now_dt: Optional[datetime] = None,
    train_updates: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Assess connection risk between leg_a and leg_b with data-quality awareness."""
    active_cfg = cfg or default_settings
    now = now_dt or datetime.now(timezone.utc)

    arr_a_sched = _resolve_minutes(leg_a, "arrival_min", "scheduled_arrival")
    dep_b_sched = _resolve_minutes(leg_b, "departure_min", "scheduled_departure")

    cancelled_a = bool(leg_a.get("is_cancelled", False))
    cancelled_b = bool(leg_b.get("is_cancelled", False))
    is_cancelled = cancelled_a or cancelled_b
    cancelled_trains = [
        str(l.get("train_number", "Unknown"))
        for l, flag in ((leg_a, cancelled_a), (leg_b, cancelled_b))
        if flag
    ]

    # Data quality inspection
    source = str(leg_a.get("update_source") or leg_a.get("source") or "stored_schedule").lower()
    source_reliability = SOURCE_RELIABILITY_MAP.get(source, 0.4)
    confidence = float(leg_a.get("confidence", 1.0)) if leg_a.get("confidence") is not None else 0.0
    observed_at = leg_a.get("last_observed_at") or leg_a.get("observed_at")

    stale = bool(leg_a.get("is_stale", False))
    if observed_at:
        obs_dt = _parse_iso(str(observed_at))
        if obs_dt is None or (now - obs_dt).total_seconds() > active_cfg.MONITOR_STALE_UPDATE_MAX_AGE_SEC:
            stale = True

    missing_data = bool(
        leg_a.get("data_missing", False)
        or leg_a.get("delay_minutes") is None
        or arr_a_sched is None
        or dep_b_sched is None
    )

    conflicting = bool(leg_a.get("has_conflict", False) or leg_b.get("has_conflict", False))
    if train_updates and len(train_updates) > 1:
        delays = {int(u.get("delay_minutes", 0)) for u in train_updates if u.get("delay_minutes") is not None}
        cancels = {bool(u.get("is_cancelled", False)) for u in train_updates}
        if (delays and (max(delays) - min(delays)) >= 10) or len(cancels) > 1:
            conflicting = True

    low_confidence = confidence < active_cfg.RISK_MIN_CONFIDENCE_THRESHOLD

    data_quality = {
        "fresh": not stale and bool(observed_at or not leg_a.get("require_live_update", False)),
        "stale": stale,
        "missing": missing_data,
        "conflicting": conflicting,
        "low_confidence": low_confidence,
        "confidence": confidence,
        "source": source,
        "source_reliability": source_reliability,
        "observed_at": observed_at,
    }

    reasons: List[str] = []

    # Missing schedule times -> UNKNOWN (unless cancelled -> CRITICAL)
    if arr_a_sched is None or dep_b_sched is None:
        if is_cancelled:
            reasons.append(f"Train(s) {', '.join(cancelled_trains)} marked cancelled.")
            return _build_result(
                risk_level="CRITICAL",
                remaining_buffer=None,
                required_transfer_time=None,
                safety_margin=None,
                is_cancelled=True,
                cancelled_trains=cancelled_trains,
                connection_missed=True,
                headline="One of your trains is cancelled.",
                reasons=reasons,
                data_quality=data_quality,
                estimated_arrival=None,
                connecting_departure=None,
            )
        reasons.append("Scheduled arrival or departure time is missing or unreadable; connection safety cannot be confirmed.")
        return _build_result(
            risk_level="UNKNOWN",
            remaining_buffer=None,
            required_transfer_time=None,
            safety_margin=None,
            is_cancelled=False,
            cancelled_trains=[],
            connection_missed=False,
            headline="Connection status unknown due to missing schedule data.",
            reasons=reasons,
            data_quality=data_quality,
            estimated_arrival=None,
            connecting_departure=None,
        )

    # Overnight wrap
    if dep_b_sched < arr_a_sched and (arr_a_sched - dep_b_sched) > 180:
        dep_b_sched += 1440

    delay_a = max(0, int(leg_a.get("delay_minutes") or 0))
    delay_b = max(0, int(leg_b.get("delay_minutes") or 0))

    # Support revised estimated arrival time & detect conflict with delay_minutes
    revised_arr_min = _resolve_minutes(leg_a, "revised_estimated_arrival_min", "revised_estimated_arrival")
    if revised_arr_min is not None:
        if revised_arr_min < arr_a_sched and (arr_a_sched - revised_arr_min) > 180:
            revised_arr_min += 1440
        if abs(revised_arr_min - (arr_a_sched + delay_a)) >= 10:
            conflicting = True
            data_quality["conflicting"] = True
        est_arr_a = max(revised_arr_min, arr_a_sched + delay_a)
    else:
        est_arr_a = arr_a_sched + delay_a

    est_dep_b = dep_b_sched + delay_b
    remaining_buffer = est_dep_b - est_arr_a

    # Required transfer time calculation
    base_transfer = max(
        5,
        int(leg_a.get("transfer_min_required") or active_cfg.RISK_DEFAULT_TRANSFER_MIN),
    )
    boarding_cutoff = max(
        0,
        int(
            leg_b.get("boarding_cutoff_min")
            if leg_b.get("boarding_cutoff_min") is not None
            else active_cfg.RISK_DEFAULT_BOARDING_CUTOFF_MIN
        ),
    )

    plat_a_verified = bool(leg_a.get("platform_verified") and leg_a.get("platform"))
    plat_b_verified = bool(leg_b.get("platform_verified") and leg_b.get("platform"))
    platform_changed = bool(
        leg_a.get("platform_changed")
        or leg_b.get("platform_changed")
        or (plat_a_verified and plat_b_verified and str(leg_a.get("platform")) != str(leg_b.get("platform")))
    )

    if plat_a_verified and plat_b_verified:
        platform_extra = active_cfg.RISK_PLATFORM_CHANGE_EXTRA_MIN if platform_changed else 0
        if platform_changed:
            reasons.append(
                f"Platform change ({leg_a.get('platform')} to {leg_b.get('platform')}) adds {platform_extra} min transfer time."
            )
    else:
        platform_extra = active_cfg.RISK_UNVERIFIED_PLATFORM_EXTRA_MIN
        reasons.append(
            f"Platform information is unavailable or unverified; added conservative {platform_extra} min transfer buffer."
        )

    required_transfer_time = base_transfer + boarding_cutoff + platform_extra
    safety_margin = remaining_buffer - required_transfer_time

    # Determine risk level
    if is_cancelled:
        risk_level = "CRITICAL"
        connection_missed = True
        headline = "One of your trains is cancelled."
        reasons.insert(0, f"Train(s) {', '.join(cancelled_trains)} marked cancelled.")
    elif stale or missing_data or conflicting or low_confidence:
        if remaining_buffer < 0 or safety_margin < active_cfg.RISK_SAFETY_MARGIN_HIGH_MIN:
            risk_level = "CRITICAL"
            connection_missed = remaining_buffer < 0
            headline = "Connection likely missed or critical despite unreliable update."
        else:
            risk_level = "UNKNOWN"
            connection_missed = False
            headline = "Connection risk cannot be confirmed due to unreliable or stale data."
        if stale:
            reasons.append("Latest train update is stale; cannot confirm on-time status.")
        if missing_data:
            reasons.append("Delay or status data is missing; not assuming zero delay.")
        if conflicting:
            reasons.append("Conflicting train updates detected; manual verification recommended.")
        if low_confidence:
            reasons.append(f"Update confidence ({confidence:.2f}) is below threshold ({active_cfg.RISK_MIN_CONFIDENCE_THRESHOLD:.2f}).")
    elif safety_margin < active_cfg.RISK_SAFETY_MARGIN_HIGH_MIN:
        risk_level = "CRITICAL"
        connection_missed = remaining_buffer < 0
        headline = "Connection likely missed." if connection_missed else "Critical transfer deficit."
        reasons.insert(
            0,
            f"Remaining buffer ({remaining_buffer} min) is less than required transfer time ({required_transfer_time} min; safety margin {safety_margin} min).",
        )
    elif safety_margin < active_cfg.RISK_SAFETY_MARGIN_MEDIUM_MIN:
        risk_level = "HIGH"
        connection_missed = False
        headline = "High risk of missing your connecting train."
        reasons.insert(
            0,
            f"Only {safety_margin} min safety margin above the {required_transfer_time} min required transfer time.",
        )
    elif safety_margin < active_cfg.RISK_SAFETY_MARGIN_LOW_MIN:
        risk_level = "MEDIUM"
        connection_missed = False
        headline = "Tight transfer window ahead."
        reasons.insert(
            0,
            f"Remaining buffer is {remaining_buffer} min with {safety_margin} min safety margin after {required_transfer_time} min transfer & cutoff.",
        )
    else:
        risk_level = "LOW"
        connection_missed = False
        headline = "Connection looks comfortable."
        reasons.insert(
            0,
            f"Remaining buffer ({remaining_buffer} min) provides a {safety_margin} min safety margin above {required_transfer_time} min required.",
        )

    if delay_a > 0:
        reasons.append(f"First train ({leg_a.get('train_number', '')}) is delayed by {delay_a} min.")
    if delay_b > 0:
        reasons.append(f"Connecting train ({leg_b.get('train_number', '')}) is delayed by {delay_b} min.")

    return _build_result(
        risk_level=risk_level,
        remaining_buffer=remaining_buffer,
        required_transfer_time=required_transfer_time,
        safety_margin=safety_margin,
        is_cancelled=is_cancelled,
        cancelled_trains=cancelled_trains,
        connection_missed=connection_missed,
        headline=headline,
        reasons=reasons,
        data_quality=data_quality,
        estimated_arrival=format_time_12h(est_arr_a),
        connecting_departure=format_time_12h(est_dep_b),
    )


def _build_result(
    *,
    risk_level: str,
    remaining_buffer: Optional[int],
    required_transfer_time: Optional[int],
    safety_margin: Optional[int],
    is_cancelled: bool,
    cancelled_trains: List[str],
    connection_missed: bool,
    headline: str,
    reasons: List[str],
    data_quality: Dict[str, Any],
    estimated_arrival: Optional[str],
    connecting_departure: Optional[str],
) -> Dict[str, Any]:
    return {
        "risk_level": risk_level,
        "remaining_buffer_min": remaining_buffer,
        "required_transfer_time_min": required_transfer_time,
        "safety_margin_min": safety_margin,
        "is_cancelled": is_cancelled,
        "cancelled_trains": cancelled_trains,
        "connection_missed": connection_missed,
        "headline": headline,
        "reasons": reasons,
        "data_quality": data_quality,
        "estimated_arrival": estimated_arrival,
        "connecting_departure": connecting_departure,
    }


def detect_risk_transition(previous_risk: Optional[str], current_risk: str) -> Dict[str, Any]:
    """Detect whether risk escalated, recovered, remained unchanged, or lost confidence."""
    curr = (current_risk or "UNKNOWN").upper()
    if not previous_risk:
        return {
            "transition": "initial",
            "previous_risk": None,
            "current_risk": curr,
            "became_more_dangerous": curr in ("HIGH", "CRITICAL"),
            "became_safer": False,
        }

    prev = previous_risk.upper()
    if prev == curr:
        return {
            "transition": "unchanged",
            "previous_risk": prev,
            "current_risk": curr,
            "became_more_dangerous": False,
            "became_safer": False,
        }

    if curr == "UNKNOWN":
        return {
            "transition": "degraded_confidence",
            "previous_risk": prev,
            "current_risk": curr,
            "became_more_dangerous": False,
            "became_safer": False,
        }

    if prev == "UNKNOWN":
        escalated = curr in ("HIGH", "CRITICAL")
        return {
            "transition": "escalated" if escalated else "resolved_unknown",
            "previous_risk": prev,
            "current_risk": curr,
            "became_more_dangerous": escalated,
            "became_safer": curr == "LOW",
        }

    prev_rank = RISK_SEVERITY_RANK.get(prev, 0)
    curr_rank = RISK_SEVERITY_RANK.get(curr, 0)
    became_more_dangerous = curr_rank > prev_rank
    became_safer = curr_rank < prev_rank
    transition = "escalated" if became_more_dangerous else ("recovered" if became_safer else "unchanged")

    return {
        "transition": transition,
        "previous_risk": prev,
        "current_risk": curr,
        "became_more_dangerous": became_more_dangerous,
        "became_safer": became_safer,
    }


def evaluate_alert_policy(
    journey_id: str,
    passenger_id: str,
    assessment: Dict[str, Any],
    transition_info: Dict[str, Any],
    recent_alerts: Optional[List[Dict[str, Any]]] = None,
    cfg: Optional[Settings] = None,
    now_dt: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Decide whether to emit an alert, enforcing escalation, deduplication, cooldown,
    cancellation override, stale-update rejection, and recovery notifications.
    """
    active_cfg = cfg or default_settings
    now = now_dt or datetime.now(timezone.utc)
    dq = assessment.get("data_quality", {})
    curr_risk = assessment["risk_level"]
    is_cancelled = bool(assessment.get("is_cancelled", False))
    existing = recent_alerts or []

    # 1. Cancellation override (highest priority; bypasses cooldown & stale checks)
    if is_cancelled:
        trains_sig = ",".join(assessment.get("cancelled_trains", [])) or "cancelled"
        dedupe_key = f"cancellation:{journey_id}:{trains_sig}"
        if any(a.get("dedupe_key") == dedupe_key for a in existing):
            return {"should_alert": False, "policy_reason": "deduplicated", "dedupe_key": dedupe_key}
        return {
            "should_alert": True,
            "alert_type": "cancellation",
            "severity": "critical",
            "bypass_cooldown": True,
            "dedupe_key": dedupe_key,
            "policy_reason": "cancellation_override",
            "title": "Train Cancellation Alert",
            "message": assessment["headline"],
        }

    # 2. Stale update rejection
    if dq.get("stale"):
        return {
            "should_alert": False,
            "policy_reason": "stale_update_rejected",
        }

    # 3. Determine alert trigger (escalation vs recovery)
    alert_type: Optional[str] = None
    severity = "info"
    bypass_cooldown = False

    if transition_info.get("became_more_dangerous"):
        alert_type = "critical_warning" if curr_risk == "CRITICAL" else "risk_escalated"
        severity = "critical" if curr_risk == "CRITICAL" else ("high" if curr_risk == "HIGH" else "warning")
        bypass_cooldown = True
    elif transition_info.get("became_safer") and not (dq.get("conflicting") or dq.get("missing") or dq.get("low_confidence")):
        alert_type = "recovery_update"
        severity = "info"
        bypass_cooldown = False

    if not alert_type:
        return {"should_alert": False, "policy_reason": "no_actionable_transition"}

    margin = assessment.get("safety_margin_min")
    prev_risk = transition_info.get("previous_risk") or "NONE"
    dedupe_key = f"{alert_type}:{journey_id}:{prev_risk}->{curr_risk}:{margin}"

    # 4. Deduplication check
    if any(a.get("dedupe_key") == dedupe_key for a in existing):
        return {"should_alert": False, "policy_reason": "deduplicated", "dedupe_key": dedupe_key}

    # 5. Cooldown check (skipped on risk escalation / cancellation override)
    if not bypass_cooldown and active_cfg.ALERT_COOLDOWN_SECONDS > 0:
        for alert in existing:
            if alert.get("alert_type") == alert_type:
                created_dt = _parse_iso(alert.get("created_at"))
                if created_dt is not None and (now - created_dt).total_seconds() < active_cfg.ALERT_COOLDOWN_SECONDS:
                    return {
                        "should_alert": False,
                        "policy_reason": "cooldown_active",
                        "dedupe_key": dedupe_key,
                    }

    return {
        "should_alert": True,
        "alert_type": alert_type,
        "severity": severity,
        "bypass_cooldown": bypass_cooldown,
        "dedupe_key": dedupe_key,
        "policy_reason": alert_type,
        "title": f"Connection {curr_risk} Alert" if alert_type != "recovery_update" else "Connection Risk Improved",
        "message": f"{assessment['headline']} {' '.join(assessment['reasons'][:2])}".strip(),
    }


def persist_assessment_and_apply_policy(
    journey_id: str,
    passenger_id: str,
    assessment: Dict[str, Any],
    ddb: Optional[DynamoDBService] = None,
    cfg: Optional[Settings] = None,
    now_dt: Optional[datetime] = None,
    sns_service: Optional[SNSNotificationService] = None,
    journey_context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Save assessment to FogRiskAssessments, detect transition, record alert, and publish to SNS."""
    active_ddb = ddb or dynamodb_service
    active_cfg = cfg or default_settings
    active_sns = sns_service or (
        SNSNotificationService(ddb=active_ddb, cfg=active_cfg) if (ddb is not None or cfg is not None) else sns_notification_service
    )
    ctx = journey_context or {}
    now = now_dt or datetime.now(timezone.utc)
    now_iso = now.isoformat()

    # Fetch previous assessment for transition detection
    prev_res = active_ddb.query_risk_assessments(journey_id, limit=1)
    previous_risk = None
    if prev_res.get("ok") and prev_res.get("items"):
        previous_risk = prev_res["items"][0].get("risk_level")

    transition_info = detect_risk_transition(previous_risk, assessment["risk_level"])

    active_ddb.record_risk_assessment(
        journey_id=journey_id,
        passenger_id=passenger_id,
        safety_margin_min=int(assessment["safety_margin_min"] if assessment["safety_margin_min"] is not None else 0),
        risk_level=assessment["risk_level"],
        connection_missed=bool(assessment["connection_missed"]),
        delay_minutes=0,
        assessed_at=now_iso,
        factors={
            "headline": assessment["headline"],
            "reasons": assessment["reasons"],
            "remaining_buffer_min": assessment["remaining_buffer_min"],
            "required_transfer_time_min": assessment["required_transfer_time_min"],
            "data_quality": assessment["data_quality"],
            "transition": transition_info,
        },
    )

    alerts_res = active_ddb.query_alert_records(journey_id, limit=25)
    recent_alerts = alerts_res.get("items", []) if alerts_res.get("ok") else []

    policy_decision = evaluate_alert_policy(
        journey_id=journey_id,
        passenger_id=passenger_id,
        assessment=assessment,
        transition_info=transition_info,
        recent_alerts=recent_alerts,
        cfg=active_cfg,
        now_dt=now,
    )

    alert_record = None
    sns_result = None
    if policy_decision.get("should_alert"):
        alert_record = active_ddb.create_alert_record(
            journey_id=journey_id,
            passenger_id=passenger_id,
            alert_type=policy_decision["alert_type"],
            dedupe_key=policy_decision["dedupe_key"],
            title=policy_decision["title"],
            message=policy_decision["message"],
            severity=policy_decision["severity"],
            sns_status="PENDING",
        )
        if alert_record.get("ok") and alert_record.get("created"):
            dq = assessment.get("data_quality", {})
            rec_verified = bool(
                ctx.get("recommendation_verified", False)
                and not dq.get("stale")
                and not dq.get("conflicting")
                and not dq.get("missing")
            )
            payload = format_sns_alert_payload(
                journey_id=journey_id,
                journey_title=str(ctx.get("title", "")),
                station=str(ctx.get("station", "")),
                first_train_delay_min=ctx.get("first_train_delay_min"),
                estimated_arrival=assessment.get("estimated_arrival"),
                connecting_departure=assessment.get("connecting_departure"),
                remaining_buffer_min=assessment.get("remaining_buffer_min"),
                risk_level=assessment["risk_level"],
                alert_type=policy_decision["alert_type"],
                reason=policy_decision["message"],
                recommended_action=ctx.get("recommended_action"),
                recommendation_verified=rec_verified,
            )
            sns_result = active_sns.publish_alert(
                journey_id=journey_id,
                dedupe_key=policy_decision["dedupe_key"],
                alert_type=policy_decision["alert_type"],
                subject=payload["subject"],
                message=payload["message"],
            )

    return {
        "assessment": assessment,
        "transition": transition_info,
        "policy": policy_decision,
        "alert_record": alert_record,
        "sns_result": sns_result,
    }
