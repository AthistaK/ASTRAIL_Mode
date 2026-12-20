"""Reusable DynamoDB integration layer for FOG MODE (Phase 2).

Integrates four DynamoDB tables:
  - FogJourneys
  - FogTrainUpdates
  - FogRiskAssessments
  - FogAlertRecords

Design guarantees:
  - Preserves SQLite as the local development fallback; never corrupts local data.
  - Uses conditional writes and idempotency keys to prevent duplicate records.
  - Enforces passenger ownership before accessing or modifying journeys.
  - Handles AWS / boto3 failures gracefully and returns structured results.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import logging
from typing import Any, Dict, List, Optional
import uuid

from app.config import Settings, settings as default_settings
from app.services.aws_client import AWSClientManager, BotoCoreError, ClientError, aws_clients

logger = logging.getLogger("fog_mode.dynamodb")


class OwnershipError(PermissionError):
    """Raised when a passenger attempts to access or modify another passenger's journey."""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_ddb_value(value: Any) -> Any:
    """Convert Python floats recursively into Decimal for boto3 DynamoDB compatibility."""
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_ddb_value(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_to_ddb_value(v) for v in value]
    return value


def _from_ddb_value(value: Any) -> Any:
    """Convert DynamoDB Decimal values back into native Python int/float."""
    if isinstance(value, Decimal):
        if value % 1 == 0:
            return int(value)
        return float(value)
    if isinstance(value, dict):
        return {k: _from_ddb_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_ddb_value(v) for v in value]
    return value


def _is_conditional_check_failed(exc: Exception) -> bool:
    if isinstance(exc, ClientError):
        code = exc.response.get("Error", {}).get("Code", "")
        return code == "ConditionalCheckFailedException"
    return False


def _safe_error_message(exc: Exception) -> str:
    if isinstance(exc, ClientError):
        err = exc.response.get("Error", {})
        return f"{err.get('Code', 'ClientError')}: {err.get('Message', str(exc))}"
    return str(exc)


class DynamoDBService:
    """Reusable CRUD, query, and idempotent write operations for FOG MODE DynamoDB tables."""

    def __init__(
        self,
        manager: Optional[AWSClientManager] = None,
        cfg: Optional[Settings] = None,
    ) -> None:
        self._cfg = cfg or (manager._cfg if manager is not None else default_settings)
        self._manager = manager or (AWSClientManager(self._cfg) if cfg is not None else aws_clients)

    def _get_table(self, table_name: str) -> Optional[Any]:
        if not self._cfg.AWS_ENABLED:
            return None
        resource = self._manager.get_dynamodb_resource()
        if resource is None:
            return None
        return resource.Table(table_name)

    def _unavailable_response(self, reason: str = "AWS DynamoDB unavailable; using local SQLite fallback.") -> Dict[str, Any]:
        return {
            "ok": False,
            "fallback": "sqlite",
            "reason": reason,
        }

    # ------------------------------------------------------------------
    # 1. FogJourneys (PK: journey_id | GSIs: passenger-journeys-index, monitoring-schedule-index)
    # ------------------------------------------------------------------

    def create_journey(
        self,
        passenger_id: str,
        title: str,
        legs: List[Dict[str, Any]],
        journey_id: Optional[str] = None,
        monitoring_status: str = "ACTIVE",
        next_check_at: Optional[str] = None,
        is_demo: bool = False,
        data_source: str = "USER_ENTERED",
    ) -> Dict[str, Any]:
        """Create a journey record idempotently using attribute_not_exists(journey_id)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        now = _utc_now_iso()
        jid = str(journey_id or f"journey_{uuid.uuid4().hex[:12]}")
        item = _to_ddb_value(
            {
                "journey_id": jid,
                "passenger_id": str(passenger_id),
                "title": title,
                "legs": legs,
                "monitoring_status": monitoring_status,
                "next_check_at": next_check_at or now,
                "is_demo": bool(is_demo),
                "data_source": data_source,
                "version": 1,
                "created_at": now,
                "updated_at": now,
            }
        )

        try:
            table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(journey_id)",
            )
            return {"ok": True, "created": True, "item": _from_ddb_value(item)}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "created": False, "idempotent_hit": True, "journey_id": jid}
            logger.warning("DynamoDB create_journey failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB create_journey error: %s", exc)
            return self._unavailable_response(str(exc))

    def get_journey(self, journey_id: str, passenger_id: Optional[str] = None) -> Dict[str, Any]:
        """Fetch a journey by journey_id and validate passenger ownership if provided."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.get_item(Key={"journey_id": str(journey_id)})
            raw = resp.get("Item")
            if not raw:
                return {"ok": True, "found": False, "item": None}

            item = _from_ddb_value(raw)
            if passenger_id is not None and str(item.get("passenger_id")) != str(passenger_id):
                raise OwnershipError("Unauthorized access to this journey.")
            return {"ok": True, "found": True, "item": item}
        except OwnershipError:
            raise
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB get_journey failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def update_journey(
        self,
        journey_id: str,
        passenger_id: str,
        legs: Optional[List[Dict[str, Any]]] = None,
        monitoring_status: Optional[str] = None,
        next_check_at: Optional[str] = None,
        last_checked_at: Optional[str] = None,
        title: Optional[str] = None,
        expected_version: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Update journey details/legs/monitoring status with passenger ownership check."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        # Verify ownership before mutating so unauthorized callers get OwnershipError
        existing = self.get_journey(journey_id, passenger_id=passenger_id)
        if not existing.get("ok"):
            return existing
        if not existing.get("found"):
            return {"ok": False, "error": "Journey not found.", "found": False}

        expr_parts: List[str] = ["#updated_at = :updated_at", "#version = if_not_exists(#version, :zero) + :one"]
        expr_names: Dict[str, str] = {"#updated_at": "updated_at", "#version": "version", "#pid": "passenger_id"}
        expr_values: Dict[str, Any] = {
            ":updated_at": _utc_now_iso(),
            ":zero": 0,
            ":one": 1,
            ":pid": str(passenger_id),
        }

        if legs is not None:
            expr_parts.append("#legs = :legs")
            expr_names["#legs"] = "legs"
            expr_values[":legs"] = _to_ddb_value(legs)
        if monitoring_status is not None:
            expr_parts.append("#monitoring_status = :monitoring_status")
            expr_names["#monitoring_status"] = "monitoring_status"
            expr_values[":monitoring_status"] = monitoring_status
        if next_check_at is not None:
            expr_parts.append("#next_check_at = :next_check_at")
            expr_names["#next_check_at"] = "next_check_at"
            expr_values[":next_check_at"] = next_check_at
        if last_checked_at is not None:
            expr_parts.append("#last_checked_at = :last_checked_at")
            expr_names["#last_checked_at"] = "last_checked_at"
            expr_values[":last_checked_at"] = last_checked_at
        if title is not None:
            expr_parts.append("#title = :title")
            expr_names["#title"] = "title"
            expr_values[":title"] = title

        condition = "attribute_exists(journey_id) AND #pid = :pid"
        if expected_version is not None:
            condition += " AND #version = :expected_version"
            expr_values[":expected_version"] = int(expected_version)

        try:
            resp = table.update_item(
                Key={"journey_id": str(journey_id)},
                UpdateExpression="SET " + ", ".join(expr_parts),
                ExpressionAttributeNames=expr_names,
                ExpressionAttributeValues=expr_values,
                ConditionExpression=condition,
                ReturnValues="ALL_NEW",
            )
            return {"ok": True, "item": _from_ddb_value(resp.get("Attributes", {}))}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": False, "conflict": True, "error": "Journey update condition failed (version conflict or ownership mismatch)."}
            logger.warning("DynamoDB update_journey failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB update_journey error: %s", exc)
            return self._unavailable_response(str(exc))

    def acquire_journey_lock(
        self,
        journey_id: str,
        worker_id: str,
        lock_ttl_sec: int = 60,
        now_iso: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Acquire a lease lock on an ACTIVE journey using a DynamoDB conditional update."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        now_dt = datetime.fromisoformat(now_iso) if now_iso else datetime.now(timezone.utc)
        now_str = now_dt.isoformat()
        expires_str = (now_dt + timedelta(seconds=max(1, int(lock_ttl_sec)))).isoformat()

        try:
            resp = table.update_item(
                Key={"journey_id": str(journey_id)},
                UpdateExpression="SET #lo = :wid, #le = :exp",
                ExpressionAttributeNames={
                    "#lo": "lock_owner",
                    "#le": "lock_expires_at",
                    "#ms": "monitoring_status",
                },
                ExpressionAttributeValues={
                    ":wid": str(worker_id),
                    ":exp": expires_str,
                    ":active": "ACTIVE",
                    ":empty": "",
                    ":now": now_str,
                },
                ConditionExpression=(
                    "attribute_exists(journey_id) AND #ms = :active AND "
                    "(attribute_not_exists(#lo) OR #lo = :empty OR #le <= :now)"
                ),
                ReturnValues="ALL_NEW",
            )
            return {"ok": True, "acquired": True, "item": _from_ddb_value(resp.get("Attributes", {}))}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "acquired": False, "reason": "already_locked_or_inactive"}
            logger.warning("DynamoDB acquire_journey_lock failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB acquire_journey_lock error: %s", exc)
            return self._unavailable_response(str(exc))

    def release_journey_lock(self, journey_id: str, worker_id: str) -> Dict[str, Any]:
        """Release a journey lease lock held by worker_id."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        try:
            table.update_item(
                Key={"journey_id": str(journey_id)},
                UpdateExpression="SET #lo = :empty, #le = :empty",
                ExpressionAttributeNames={"#lo": "lock_owner", "#le": "lock_expires_at"},
                ExpressionAttributeValues={":wid": str(worker_id), ":empty": ""},
                ConditionExpression="attribute_exists(journey_id) AND #lo = :wid",
            )
            return {"ok": True, "released": True}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "released": False}
            logger.warning("DynamoDB release_journey_lock failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB release_journey_lock error: %s", exc)
            return self._unavailable_response(str(exc))

    def query_journeys_by_passenger(self, passenger_id: str, limit: int = 50) -> Dict[str, Any]:
        """Query journeys for a passenger via passenger-journeys-index."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                IndexName="passenger-journeys-index",
                KeyConditionExpression="passenger_id = :pid",
                ExpressionAttributeValues={":pid": str(passenger_id)},
                ScanIndexForward=False,
                Limit=limit,
            )
            items = [_from_ddb_value(i) for i in resp.get("Items", [])]
            return {"ok": True, "items": items}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_journeys_by_passenger failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def query_due_monitored_journeys(
        self,
        as_of_iso: Optional[str] = None,
        monitoring_status: str = "ACTIVE",
        limit: int = 50,
    ) -> Dict[str, Any]:
        """Query journeys due for monitoring check via monitoring-schedule-index."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_JOURNEYS)
        if table is None:
            return self._unavailable_response()

        cutoff = as_of_iso or _utc_now_iso()
        try:
            resp = table.query(
                IndexName="monitoring-schedule-index",
                KeyConditionExpression="monitoring_status = :ms AND next_check_at <= :cutoff",
                ExpressionAttributeValues={":ms": monitoring_status, ":cutoff": cutoff},
                ScanIndexForward=True,
                Limit=limit,
            )
            items = [_from_ddb_value(i) for i in resp.get("Items", [])]
            return {"ok": True, "items": items}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_due_monitored_journeys failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    # ------------------------------------------------------------------
    # 2. FogTrainUpdates (PK: train_number, SK: observed_at | GSI: journey-updates-index)
    # ------------------------------------------------------------------

    def record_train_update(
        self,
        train_number: str,
        delay_minutes: int,
        estimated_arrival: str,
        departure: str,
        platform: str,
        source: str,
        observed_at: Optional[str] = None,
        confidence: float = 1.0,
        journey_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Store a train update idempotently (PK=train_number, SK=observed_at)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_TRAIN_UPDATES)
        if table is None:
            return self._unavailable_response()

        obs = observed_at or _utc_now_iso()
        item: Dict[str, Any] = {
            "train_number": str(train_number),
            "observed_at": obs,
            "delay_minutes": int(delay_minutes),
            "estimated_arrival": estimated_arrival,
            "departure": departure,
            "platform": platform,
            "source": source,
            "confidence": float(confidence),
            "created_at": _utc_now_iso(),
        }
        if journey_id is not None:
            item["journey_id"] = str(journey_id)

        ddb_item = _to_ddb_value(item)
        try:
            table.put_item(
                Item=ddb_item,
                ConditionExpression="attribute_not_exists(train_number) AND attribute_not_exists(observed_at)",
            )
            return {"ok": True, "created": True, "item": _from_ddb_value(ddb_item)}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "created": False, "idempotent_hit": True, "train_number": str(train_number), "observed_at": obs}
            logger.warning("DynamoDB record_train_update failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB record_train_update error: %s", exc)
            return self._unavailable_response(str(exc))

    def get_train_update(self, train_number: str, observed_at: str) -> Dict[str, Any]:
        """Read a specific train update by (train_number, observed_at)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_TRAIN_UPDATES)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.get_item(Key={"train_number": str(train_number), "observed_at": observed_at})
            raw = resp.get("Item")
            return {"ok": True, "found": raw is not None, "item": _from_ddb_value(raw) if raw else None}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB get_train_update failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def query_train_updates(self, train_number: str, limit: int = 25) -> Dict[str, Any]:
        """Query recent updates for a train_number (newest first)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_TRAIN_UPDATES)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                KeyConditionExpression="train_number = :tn",
                ExpressionAttributeValues={":tn": str(train_number)},
                ScanIndexForward=False,
                Limit=limit,
            )
            return {"ok": True, "items": [_from_ddb_value(i) for i in resp.get("Items", [])]}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_train_updates failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def query_train_updates_by_journey(self, journey_id: str, limit: int = 50) -> Dict[str, Any]:
        """Query train updates for a journey via journey-updates-index."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_TRAIN_UPDATES)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                IndexName="journey-updates-index",
                KeyConditionExpression="journey_id = :jid",
                ExpressionAttributeValues={":jid": str(journey_id)},
                ScanIndexForward=False,
                Limit=limit,
            )
            return {"ok": True, "items": [_from_ddb_value(i) for i in resp.get("Items", [])]}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_train_updates_by_journey failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    # ------------------------------------------------------------------
    # 3. FogRiskAssessments (PK: journey_id, SK: assessed_at | GSI: risk-level-index)
    # ------------------------------------------------------------------

    def record_risk_assessment(
        self,
        journey_id: str,
        passenger_id: str,
        safety_margin_min: int,
        risk_level: str,
        connection_missed: bool = False,
        delay_minutes: int = 0,
        assessed_at: Optional[str] = None,
        factors: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Store a risk assessment snapshot idempotently (PK=journey_id, SK=assessed_at)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_RISK_ASSESSMENTS)
        if table is None:
            return self._unavailable_response()

        ts = assessed_at or _utc_now_iso()
        ddb_item = _to_ddb_value(
            {
                "journey_id": str(journey_id),
                "assessed_at": ts,
                "assessment_id": f"risk_{uuid.uuid4().hex[:10]}",
                "passenger_id": str(passenger_id),
                "safety_margin_min": int(safety_margin_min),
                "risk_level": str(risk_level),
                "connection_missed": bool(connection_missed),
                "delay_minutes": int(delay_minutes),
                "factors": factors or {},
                "created_at": ts,
            }
        )

        try:
            table.put_item(
                Item=ddb_item,
                ConditionExpression="attribute_not_exists(journey_id) AND attribute_not_exists(assessed_at)",
            )
            return {"ok": True, "created": True, "item": _from_ddb_value(ddb_item)}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "created": False, "idempotent_hit": True, "journey_id": str(journey_id), "assessed_at": ts}
            logger.warning("DynamoDB record_risk_assessment failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB record_risk_assessment error: %s", exc)
            return self._unavailable_response(str(exc))

    def query_risk_assessments(
        self,
        journey_id: str,
        passenger_id: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        """Query risk assessment history for a journey (newest first)."""
        if passenger_id is not None:
            ownership = self.get_journey(journey_id, passenger_id=passenger_id)
            if not ownership.get("ok"):
                return ownership

        table = self._get_table(self._cfg.DYNAMODB_TABLE_RISK_ASSESSMENTS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                KeyConditionExpression="journey_id = :jid",
                ExpressionAttributeValues={":jid": str(journey_id)},
                ScanIndexForward=False,
                Limit=limit,
            )
            return {"ok": True, "items": [_from_ddb_value(i) for i in resp.get("Items", [])]}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_risk_assessments failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    # ------------------------------------------------------------------
    # 4. FogAlertRecords (PK: journey_id, SK: dedupe_key | GSI: passenger-alerts-index)
    # ------------------------------------------------------------------

    def create_alert_record(
        self,
        journey_id: str,
        passenger_id: str,
        alert_type: str,
        dedupe_key: str,
        title: str,
        message: str,
        severity: str = "info",
        language: str = "en",
        sns_status: str = "PENDING",
        sns_message_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create an alert record with atomic deduplication on (journey_id, dedupe_key)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_ALERT_RECORDS)
        if table is None:
            return self._unavailable_response()

        now = _utc_now_iso()
        raw_item: Dict[str, Any] = {
            "journey_id": str(journey_id),
            "dedupe_key": str(dedupe_key),
            "alert_id": f"alert_{uuid.uuid4().hex[:12]}",
            "passenger_id": str(passenger_id),
            "alert_type": str(alert_type),
            "severity": str(severity),
            "title": title,
            "message": message,
            "language": language,
            "sns_status": sns_status,
            "created_at": now,
            "updated_at": now,
        }
        if sns_message_id:
            raw_item["sns_message_id"] = sns_message_id

        ddb_item = _to_ddb_value(raw_item)
        try:
            table.put_item(
                Item=ddb_item,
                ConditionExpression="attribute_not_exists(journey_id) AND attribute_not_exists(dedupe_key)",
            )
            return {"ok": True, "created": True, "deduplicated": False, "item": _from_ddb_value(ddb_item)}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": True, "created": False, "deduplicated": True, "journey_id": str(journey_id), "dedupe_key": str(dedupe_key)}
            logger.warning("DynamoDB create_alert_record failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB create_alert_record error: %s", exc)
            return self._unavailable_response(str(exc))

    def get_alert_record(self, journey_id: str, dedupe_key: str) -> Dict[str, Any]:
        """Read a single alert record by (journey_id, dedupe_key)."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_ALERT_RECORDS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.get_item(Key={"journey_id": str(journey_id), "dedupe_key": str(dedupe_key)})
            raw = resp.get("Item")
            return {"ok": True, "found": raw is not None, "item": _from_ddb_value(raw) if raw else None}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB get_alert_record failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def update_alert_sns_status(
        self,
        journey_id: str,
        dedupe_key: str,
        sns_status: str,
        sns_message_id: Optional[str] = None,
        sns_error: Optional[str] = None,
        published_at: Optional[str] = None,
        delivery_note: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Update SNS publication status for an existing alert record."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_ALERT_RECORDS)
        if table is None:
            return self._unavailable_response()

        expr_parts = ["sns_status = :sns_status", "updated_at = :updated_at"]
        expr_values: Dict[str, Any] = {
            ":sns_status": sns_status,
            ":updated_at": _utc_now_iso(),
        }
        if sns_message_id is not None:
            expr_parts.append("sns_message_id = :mid")
            expr_values[":mid"] = sns_message_id
        if sns_error is not None:
            expr_parts.append("sns_error = :serr")
            expr_values[":serr"] = sns_error
        if published_at is not None:
            expr_parts.append("published_at = :pat")
            expr_values[":pat"] = published_at
        if delivery_note is not None:
            expr_parts.append("delivery_note = :dnote")
            expr_values[":dnote"] = delivery_note

        try:
            resp = table.update_item(
                Key={"journey_id": str(journey_id), "dedupe_key": str(dedupe_key)},
                UpdateExpression="SET " + ", ".join(expr_parts),
                ExpressionAttributeValues=expr_values,
                ConditionExpression="attribute_exists(journey_id) AND attribute_exists(dedupe_key)",
                ReturnValues="ALL_NEW",
            )
            return {"ok": True, "item": _from_ddb_value(resp.get("Attributes", {}))}
        except ClientError as exc:
            if _is_conditional_check_failed(exc):
                return {"ok": False, "found": False, "error": "Alert record not found."}
            logger.warning("DynamoDB update_alert_sns_status failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))
        except (BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB update_alert_sns_status error: %s", exc)
            return self._unavailable_response(str(exc))

    def query_alert_records(
        self,
        journey_id: str,
        passenger_id: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        """Query alert history for a journey."""
        if passenger_id is not None:
            ownership = self.get_journey(journey_id, passenger_id=passenger_id)
            if not ownership.get("ok"):
                return ownership

        table = self._get_table(self._cfg.DYNAMODB_TABLE_ALERT_RECORDS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                KeyConditionExpression="journey_id = :jid",
                ExpressionAttributeValues={":jid": str(journey_id)},
                Limit=limit,
            )
            return {"ok": True, "items": [_from_ddb_value(i) for i in resp.get("Items", [])]}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_alert_records failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))

    def query_alerts_by_passenger(self, passenger_id: str, limit: int = 50) -> Dict[str, Any]:
        """Query alerts for a passenger via passenger-alerts-index."""
        table = self._get_table(self._cfg.DYNAMODB_TABLE_ALERT_RECORDS)
        if table is None:
            return self._unavailable_response()

        try:
            resp = table.query(
                IndexName="passenger-alerts-index",
                KeyConditionExpression="passenger_id = :pid",
                ExpressionAttributeValues={":pid": str(passenger_id)},
                ScanIndexForward=False,
                Limit=limit,
            )
            return {"ok": True, "items": [_from_ddb_value(i) for i in resp.get("Items", [])]}
        except (ClientError, BotoCoreError, Exception) as exc:
            logger.warning("DynamoDB query_alerts_by_passenger failed: %s", _safe_error_message(exc))
            return self._unavailable_response(_safe_error_message(exc))


dynamodb_service = DynamoDBService()
