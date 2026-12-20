"""Automated background journey monitoring worker for FOG MODE (Phase 3).

Runs continuously inside the FastAPI process (via asyncio.to_thread so synchronous
boto3 calls never block request handling) or as a standalone worker process.

Important operational note:
  Monitoring pauses if the host process stops, crashes, or enters sleep/hibernation.
  Overdue journeys (next_check_at <= now) and expired worker locks are automatically
  recovered when the process restarts.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import logging
import os
import signal
import socket
import threading
import time
from typing import Any, Callable, Dict, List, Optional
import uuid

from app.config import Settings, settings as default_settings
from app.services.dynamodb_service import DynamoDBService, dynamodb_service
from app.services.provider_base import DemoTrainStatusProvider
from app.services.risk_assessment_service import (
    RISK_SEVERITY_RANK,
    assess_connection_reliability,
    persist_assessment_and_apply_policy,
)
from app.services.risk_engine import evaluate_full_journey, parse_time_to_min

logger = logging.getLogger("fog_mode.monitor")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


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


def compute_next_check(
    risk_level: str,
    cfg: Settings,
    now_dt: Optional[datetime] = None,
    completed: bool = False,
) -> Dict[str, Any]:
    """Compute next monitoring_status and next_check_at based on risk level."""
    now = now_dt or _utc_now()
    normalized = (risk_level or "LOW").upper()

    if completed or normalized == "COMPLETED":
        return {
            "monitoring_status": "COMPLETED",
            "interval_seconds": 0,
            "next_check_at": now.isoformat(),
        }

    interval_map = {
        "LOW": max(0, int(cfg.MONITOR_INTERVAL_LOW_SEC)),
        "MEDIUM": max(0, int(cfg.MONITOR_INTERVAL_MEDIUM_SEC)),
        "HIGH": max(0, int(cfg.MONITOR_INTERVAL_HIGH_SEC)),
        "UNKNOWN": max(0, int(cfg.MONITOR_INTERVAL_HIGH_SEC)),
        "CRITICAL": max(0, int(cfg.MONITOR_INTERVAL_CRITICAL_SEC)),
    }
    interval_sec = interval_map.get(normalized, max(0, int(cfg.MONITOR_INTERVAL_LOW_SEC)))
    next_dt = now + timedelta(seconds=interval_sec)
    return {
        "monitoring_status": "ACTIVE",
        "interval_seconds": interval_sec,
        "next_check_at": next_dt.isoformat(),
    }


def is_stale_train_update(
    observed_at: Optional[str],
    last_observed_at: Optional[str],
    max_age_sec: int,
    now_dt: Optional[datetime] = None,
) -> bool:
    """Return True if an incoming train update is invalid, too old, or older than last seen."""
    obs_dt = _parse_iso(observed_at)
    if obs_dt is None:
        return True

    now = now_dt or _utc_now()
    age_sec = (now - obs_dt).total_seconds()
    if age_sec > max(0, int(max_age_sec)):
        return True

    if last_observed_at:
        prev_dt = _parse_iso(last_observed_at)
        if prev_dt is not None and obs_dt <= prev_dt:
            return True

    return False


def default_train_update_fetcher(
    train_number: str,
    leg: Dict[str, Any],
    ddb: DynamoDBService,
    is_demo: bool = False,
) -> Optional[Dict[str, Any]]:
    """Fetch latest non-fabricated train update from DynamoDB or DemoTrainStatusProvider."""
    # 1. Check for any latest update already recorded in FogTrainUpdates
    ddb_res = ddb.query_train_updates(train_number, limit=1)
    if ddb_res.get("ok") and ddb_res.get("items"):
        latest = ddb_res["items"][0]
        return {
            "train_number": train_number,
            "delay_minutes": int(latest.get("delay_minutes", leg.get("delay_minutes", 0))),
            "estimated_arrival": latest.get("estimated_arrival") or leg.get("scheduled_arrival", ""),
            "departure": latest.get("departure") or leg.get("scheduled_departure", ""),
            "platform": latest.get("platform") or leg.get("platform") or "TBD",
            "source": latest.get("source") or "dynamodb_feed",
            "observed_at": latest.get("observed_at"),
            "confidence": float(latest.get("confidence", 0.9)),
        }

    # 2. If demo journey, read from DemoTrainStatusProvider (no live railway fabrication)
    if is_demo:
        provider = DemoTrainStatusProvider()
        now_iso = _utc_now().isoformat()
        for candidate in (provider.get_first_train(), provider.get_connecting_train()):
            if str(candidate.get("train_number", "")).upper() == str(train_number).upper():
                return {
                    "train_number": train_number,
                    "delay_minutes": int(leg.get("delay_minutes", candidate.get("delay_minutes", 0))),
                    "estimated_arrival": leg.get("scheduled_arrival", ""),
                    "departure": leg.get("scheduled_departure", ""),
                    "platform": leg.get("platform") or "Platform 1",
                    "source": provider.provider_name,
                    "observed_at": now_iso,
                    "confidence": 1.0,
                }

    # 3. No live adapter connected; preserve existing leg data honestly without fabricating
    return None


class MonitoringWorker:
    """Background worker that polls due journeys, evaluates risk, and schedules next checks."""

    def __init__(
        self,
        ddb: Optional[DynamoDBService] = None,
        cfg: Optional[Settings] = None,
        update_fetcher: Optional[Callable[[str, Dict[str, Any], DynamoDBService, bool], Optional[Dict[str, Any]]]] = None,
        worker_id: Optional[str] = None,
    ) -> None:
        self._cfg = cfg or default_settings
        self._ddb = ddb or dynamodb_service
        self._update_fetcher = update_fetcher or default_train_update_fetcher
        self.worker_id = worker_id or f"{socket.gethostname()}-{os.getpid()}-{uuid.uuid4().hex[:6]}"

        self._task: Optional[asyncio.Task] = None
        self._stop_event: Optional[asyncio.Event] = None
        self._cycle_lock = threading.Lock()
        self._running = False

        self.last_cycle_started_at: Optional[str] = None
        self.last_cycle_completed_at: Optional[str] = None
        self.last_error: Optional[str] = None
        self.cycles_completed: int = 0
        self.journeys_processed: int = 0
        self.errors_count: int = 0

    @property
    def is_running(self) -> bool:
        return self._running

    def get_status(self) -> Dict[str, Any]:
        return {
            "worker_id": self.worker_id,
            "enabled": bool(self._cfg.MONITOR_ENABLED),
            "running": self._running,
            "aws_enabled": bool(self._cfg.AWS_ENABLED),
            "poll_interval_sec": self._cfg.MONITOR_POLL_INTERVAL_SEC,
            "intervals_sec": {
                "LOW": self._cfg.MONITOR_INTERVAL_LOW_SEC,
                "MEDIUM": self._cfg.MONITOR_INTERVAL_MEDIUM_SEC,
                "HIGH": self._cfg.MONITOR_INTERVAL_HIGH_SEC,
                "CRITICAL": self._cfg.MONITOR_INTERVAL_CRITICAL_SEC,
            },
            "last_cycle_started_at": self.last_cycle_started_at,
            "last_cycle_completed_at": self.last_cycle_completed_at,
            "cycles_completed": self.cycles_completed,
            "journeys_processed": self.journeys_processed,
            "errors_count": self.errors_count,
            "last_error": self.last_error,
            "host_sleep_note": "Monitoring runs in-process and pauses if the host stops or sleeps; overdue checks recover on restart.",
        }

    def run_cycle(self, now_dt: Optional[datetime] = None) -> Dict[str, Any]:
        """Execute one synchronous monitoring cycle (safe to run in asyncio.to_thread)."""
        if not self._cycle_lock.acquire(blocking=False):
            return {"ok": True, "skipped": True, "reason": "cycle_already_in_progress"}

        now = now_dt or _utc_now()
        now_iso = now.isoformat()
        self.last_cycle_started_at = now_iso
        processed = 0
        skipped_locked = 0
        errors = 0

        try:
            if not self._cfg.MONITOR_ENABLED or not self._cfg.AWS_ENABLED:
                self.last_cycle_completed_at = _utc_now().isoformat()
                self.cycles_completed += 1
                return {
                    "ok": True,
                    "skipped": True,
                    "reason": "monitoring_or_aws_disabled",
                    "processed": 0,
                }

            due_res = self._ddb.query_due_monitored_journeys(as_of_iso=now_iso, monitoring_status="ACTIVE")
            if not due_res.get("ok"):
                err = due_res.get("reason", "Failed to query due journeys")
                self.last_error = err
                self.errors_count += 1
                return {"ok": False, "error": err, "processed": 0}

            for journey in due_res.get("items", []):
                jid = str(journey.get("journey_id", ""))
                if not jid:
                    continue
                lock_res = self._ddb.acquire_journey_lock(
                    journey_id=jid,
                    worker_id=self.worker_id,
                    lock_ttl_sec=self._cfg.MONITOR_LOCK_TTL_SEC,
                    now_iso=now_iso,
                )
                if not lock_res.get("ok") or not lock_res.get("acquired"):
                    skipped_locked += 1
                    continue

                try:
                    self._process_single_journey(journey, now)
                    processed += 1
                    self.journeys_processed += 1
                except Exception as exc:
                    errors += 1
                    self.errors_count += 1
                    self.last_error = str(exc)
                    logger.exception("Error monitoring journey %s", jid)
                finally:
                    self._ddb.release_journey_lock(jid, self.worker_id)

            self.last_cycle_completed_at = _utc_now().isoformat()
            self.cycles_completed += 1
            return {
                "ok": True,
                "processed": processed,
                "skipped_locked": skipped_locked,
                "errors": errors,
                "completed_at": self.last_cycle_completed_at,
            }
        except Exception as exc:
            self.errors_count += 1
            self.last_error = str(exc)
            logger.exception("Unhandled error in monitoring cycle")
            return {"ok": False, "error": str(exc), "processed": processed}
        finally:
            self._cycle_lock.release()

    def _process_single_journey(self, journey: Dict[str, Any], now_dt: datetime) -> Dict[str, Any]:
        jid = str(journey["journey_id"])
        pid = str(journey["passenger_id"])
        is_demo = bool(journey.get("is_demo", False))
        legs: List[Dict[str, Any]] = [dict(l) for l in journey.get("legs", [])]
        now_iso = now_dt.isoformat()

        updated_legs: List[Dict[str, Any]] = []
        for idx, leg in enumerate(legs, start=1):
            leg_copy = dict(leg)
            leg_copy.setdefault("id", leg_copy.get("leg_id") or idx)
            leg_copy.setdefault("leg_order", idx)
            if "departure_min" not in leg_copy:
                leg_copy["departure_min"] = parse_time_to_min(str(leg_copy.get("scheduled_departure", "")), fallback=1020)
            if "arrival_min" not in leg_copy:
                leg_copy["arrival_min"] = parse_time_to_min(str(leg_copy.get("scheduled_arrival", "")), fallback=1200)

            train_num = str(leg_copy.get("train_number", "")).strip()
            if train_num:
                update = self._update_fetcher(train_num, leg_copy, self._ddb, is_demo)
                if update and not is_stale_train_update(
                    observed_at=update.get("observed_at"),
                    last_observed_at=leg_copy.get("last_observed_at"),
                    max_age_sec=self._cfg.MONITOR_STALE_UPDATE_MAX_AGE_SEC,
                    now_dt=now_dt,
                ):
                    leg_copy["delay_minutes"] = int(update.get("delay_minutes", leg_copy.get("delay_minutes", 0)))
                    if update.get("platform"):
                        leg_copy["platform"] = update["platform"]
                    if "platform_verified" in update:
                        leg_copy["platform_verified"] = bool(update["platform_verified"])
                    leg_copy["last_observed_at"] = update["observed_at"]
                    leg_copy["update_source"] = update.get("source", "provider")
                    leg_copy["confidence"] = float(update.get("confidence", 1.0))

                    self._ddb.record_train_update(
                        train_number=train_num,
                        delay_minutes=leg_copy["delay_minutes"],
                        estimated_arrival=str(update.get("estimated_arrival", leg_copy.get("scheduled_arrival", ""))),
                        departure=str(update.get("departure", leg_copy.get("scheduled_departure", ""))),
                        platform=str(leg_copy.get("platform", "TBD")),
                        source=str(update.get("source", "provider")),
                        observed_at=str(update["observed_at"]),
                        confidence=float(update.get("confidence", 1.0)),
                        journey_id=jid,
                    )
            updated_legs.append(leg_copy)

        journey_row = {
            "id": jid,
            "user_id": pid,
            "title": journey.get("title", "Monitored Journey"),
            "is_demo": is_demo,
            "is_active": journey.get("monitoring_status", "ACTIVE") == "ACTIVE",
            "data_source": journey.get("data_source", "USER_ENTERED"),
            "updated_at": now_iso,
        }
        evaluation = evaluate_full_journey(journey_row, updated_legs) if updated_legs else {"primary_connection": None}
        primary = evaluation.get("primary_connection")

        any_cancelled = any(bool(l.get("is_cancelled")) for l in updated_legs)
        if journey.get("monitoring_status") == "COMPLETED":
            risk_level = "COMPLETED"
            safety_margin = int(primary["remaining_buffer_minutes"]) if primary else 0
            connection_missed = bool(primary["connection_missed"]) if primary else False
            delay_min = int(primary["delay_minutes"]) if primary else 0
            self._ddb.record_risk_assessment(
                journey_id=jid,
                passenger_id=pid,
                safety_margin_min=safety_margin,
                risk_level=risk_level,
                connection_missed=connection_missed,
                delay_minutes=delay_min,
                assessed_at=now_iso,
                factors={"headline": "Journey monitoring completed", "worker_id": self.worker_id},
            )
        elif len(updated_legs) >= 2:
            pair_assessments = [
                assess_connection_reliability(
                    updated_legs[i],
                    updated_legs[i + 1],
                    cfg=self._cfg,
                    now_dt=now_dt,
                )
                for i in range(len(updated_legs) - 1)
            ]
            worst = max(
                pair_assessments,
                key=lambda a: (
                    RISK_SEVERITY_RANK.get(a["risk_level"], 3 if a["risk_level"] == "UNKNOWN" else 0),
                    -(a["safety_margin_min"] if a["safety_margin_min"] is not None else -999),
                ),
            )
            risk_level = worst["risk_level"]
            safety_margin = int(worst["safety_margin_min"] if worst["safety_margin_min"] is not None else 0)
            persist_assessment_and_apply_policy(
                journey_id=jid,
                passenger_id=pid,
                assessment=worst,
                ddb=self._ddb,
                cfg=self._cfg,
                now_dt=now_dt,
                journey_context={
                    "title": journey.get("title", ""),
                    "station": primary.get("station", "") if primary else updated_legs[0].get("destination", ""),
                    "first_train_delay_min": int(updated_legs[0].get("delay_minutes", 0)),
                    "recommended_action": primary.get("recommendation") if primary else None,
                    "recommendation_verified": False,
                },
            )
        else:
            risk_level = "CRITICAL" if any_cancelled else "LOW"
            safety_margin = 0
            connection_missed = any_cancelled
            delay_min = max((int(l.get("delay_minutes", 0)) for l in updated_legs), default=0)
            self._ddb.record_risk_assessment(
                journey_id=jid,
                passenger_id=pid,
                safety_margin_min=safety_margin,
                risk_level=risk_level,
                connection_missed=connection_missed,
                delay_minutes=delay_min,
                assessed_at=now_iso,
                factors={
                    "headline": primary.get("headline") if primary else "Single-leg or no transfer risk",
                    "worker_id": self.worker_id,
                },
            )

        schedule = compute_next_check(
            risk_level=risk_level,
            cfg=self._cfg,
            now_dt=now_dt,
            completed=(risk_level == "COMPLETED"),
        )
        self._ddb.update_journey(
            journey_id=jid,
            passenger_id=pid,
            legs=updated_legs,
            monitoring_status=schedule["monitoring_status"],
            next_check_at=schedule["next_check_at"],
            last_checked_at=now_iso,
        )
        return {
            "journey_id": jid,
            "risk_level": risk_level,
            "safety_margin_min": safety_margin,
            "next_check_at": schedule["next_check_at"],
            "monitoring_status": schedule["monitoring_status"],
        }

    async def start(self) -> None:
        """Start the background monitoring loop inside FastAPI's event loop."""
        if self._running or not self._cfg.MONITOR_ENABLED:
            return
        self._stop_event = asyncio.Event()
        self._running = True
        self._task = asyncio.create_task(self._loop(), name="fog-mode-monitoring-worker")
        logger.info("Background journey monitoring worker started (worker_id=%s)", self.worker_id)

    async def stop(self) -> None:
        """Gracefully stop the background monitoring loop and wait for in-flight cycle."""
        if not self._running:
            return
        self._running = False
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            try:
                await asyncio.wait_for(self._task, timeout=10.0)
            except asyncio.TimeoutError:
                self._task.cancel()
                try:
                    await self._task
                except asyncio.CancelledError:
                    pass
            self._task = None
        logger.info("Background journey monitoring worker stopped (worker_id=%s)", self.worker_id)

    async def _loop(self) -> None:
        poll_sec = max(1, int(self._cfg.MONITOR_POLL_INTERVAL_SEC))
        while self._running and self._stop_event is not None and not self._stop_event.is_set():
            try:
                await asyncio.to_thread(self.run_cycle)
            except Exception as exc:
                self.errors_count += 1
                self.last_error = str(exc)
                logger.exception("Monitoring worker loop error")
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=poll_sec)
            except asyncio.TimeoutError:
                continue


monitoring_worker = MonitoringWorker()


def run_standalone_worker() -> None:
    """Run the monitoring worker as a standalone blocking process."""
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    stop_requested = threading.Event()

    def _handle_signal(_signum, _frame):
        logger.info("Shutdown signal received; stopping monitoring worker...")
        stop_requested.set()

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    poll_sec = max(1, int(default_settings.MONITOR_POLL_INTERVAL_SEC))
    logger.info("Standalone monitoring worker started (worker_id=%s)", monitoring_worker.worker_id)
    while not stop_requested.is_set():
        monitoring_worker.run_cycle()
        stop_requested.wait(timeout=poll_sec)
    logger.info("Standalone monitoring worker exited cleanly.")


if __name__ == "__main__":
    run_standalone_worker()
