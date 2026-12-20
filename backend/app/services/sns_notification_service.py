"""Phase 5: AWS SNS notification integration (email-first, SMS optional/disabled by default).

Design guarantees:
  - Uses boto3 SNS client via AWSClientManager; credentials stay exclusively on backend.
  - Distinguishes SNS publish acceptance (`PUBLISHED_TO_SNS`, `delivery_confirmed=False`)
    from confirmed end-user email delivery.
  - Retries transient SNS publish failures safely without creating duplicate alert records.
  - Records SNS message IDs, publication timestamps, and outcomes in FogAlertRecords.
"""

from __future__ import annotations

from datetime import datetime, timezone
import logging
import re
import time
from typing import Any, Dict, Optional

from app.config import Settings, settings as default_settings
from app.services.aws_client import AWSClientManager, BotoCoreError, ClientError, aws_clients
from app.services.dynamodb_service import DynamoDBService, dynamodb_service

logger = logging.getLogger("fog_mode.sns")

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")

DELIVERY_NOTE_PUBLISHED = (
    "Accepted by AWS SNS for topic fan-out. Email delivery depends on a confirmed "
    "subscription and is not guaranteed by SNS Publish acceptance alone."
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def format_sns_alert_payload(
    *,
    journey_id: str,
    journey_title: str,
    station: str,
    first_train_delay_min: Optional[int],
    estimated_arrival: Optional[str],
    connecting_departure: Optional[str],
    remaining_buffer_min: Optional[int],
    risk_level: str,
    alert_type: str,
    reason: str,
    recommended_action: Optional[str] = None,
    recommendation_verified: bool = False,
) -> Dict[str, str]:
    """Build a concise SNS subject (<=100 chars) and detailed alert message."""
    subject = f"[FOG MODE] {risk_level} Connection Alert: {journey_title or journey_id}"[:100]

    delay_str = f"{first_train_delay_min} min" if first_train_delay_min is not None else "Unknown"
    buffer_str = f"{remaining_buffer_min} min" if remaining_buffer_min is not None else "Unknown"
    eta_str = estimated_arrival or "Unknown"
    dep_str = connecting_departure or "Unknown"

    lines = [
        f"Journey Reference: {journey_id}" + (f" ({journey_title})" if journey_title else ""),
        f"Connecting Station: {station or 'N/A'}",
        f"First Train Delay: {delay_str}",
        f"Estimated Arrival: {eta_str}",
        f"Connecting Train Departure: {dep_str}",
        f"Remaining Connection Buffer: {buffer_str}",
        f"Current Risk Level: {risk_level}",
        f"Alert Type: {alert_type}",
        f"Reason: {reason}",
    ]
    if recommended_action and recommendation_verified:
        lines.append(f"Recommended Next Action (Verified): {recommended_action}")

    lines.append("")
    lines.append("Note: This notification was dispatched via AWS SNS (fog-mode-alerts).")
    return {"subject": subject, "message": "\n".join(lines)}


class SNSNotificationService:
    """Handles AWS SNS email subscriptions and fault-tolerant alert publishing."""

    def __init__(
        self,
        manager: Optional[AWSClientManager] = None,
        ddb: Optional[DynamoDBService] = None,
        cfg: Optional[Settings] = None,
    ) -> None:
        self._cfg = cfg or (manager._cfg if manager is not None else default_settings)
        self._manager = manager or (AWSClientManager(self._cfg) if cfg is not None else aws_clients)
        self._ddb = ddb or (DynamoDBService(manager=self._manager, cfg=self._cfg) if cfg is not None else dynamodb_service)

    def subscribe_email(self, email: str) -> Dict[str, Any]:
        """Subscribe a user's email address to the fog-mode-alerts SNS topic."""
        cleaned = (email or "").strip()
        if not _EMAIL_RE.match(cleaned):
            return {"ok": False, "error": "Please provide a valid email address."}

        if not self._cfg.AWS_ENABLED:
            return {
                "ok": False,
                "fallback": "local",
                "status": "aws_disabled",
                "confirmation_required": True,
                "note": "AWS is disabled (AWS_ENABLED=false). Email preference saved locally only.",
            }

        if not self._cfg.SNS_TOPIC_ARN:
            return {
                "ok": False,
                "status": "topic_not_configured",
                "confirmation_required": True,
                "note": "SNS topic ARN is not configured on the backend.",
            }

        sns_client = self._manager.get_sns_client()
        if sns_client is None:
            return {
                "ok": False,
                "status": "sns_unavailable",
                "confirmation_required": True,
                "note": "AWS SNS client is unavailable (missing credentials).",
            }

        try:
            resp = sns_client.subscribe(
                TopicArn=self._cfg.SNS_TOPIC_ARN,
                Protocol="email",
                Endpoint=cleaned,
                ReturnSubscriptionArn=True,
            )
            sub_arn = resp.get("SubscriptionArn", "pending confirmation")
            is_pending = "pending" in str(sub_arn).lower()
            return {
                "ok": True,
                "status": "PendingConfirmation" if is_pending else "Subscribed",
                "confirmation_required": True,
                "note": (
                    f"AWS SNS sent a subscription confirmation email to {cleaned}. "
                    "You MUST open that email and click 'Confirm subscription' before alerts can be received."
                ),
            }
        except (ClientError, BotoCoreError, Exception) as exc:
            err = _safe_sns_error(exc)
            logger.warning("SNS email subscribe failed: %s", err)
            return {"ok": False, "status": "error", "error": err}

    def publish_alert(
        self,
        *,
        journey_id: str,
        dedupe_key: str,
        alert_type: str,
        subject: str,
        message: str,
        retry_delay_sec: float = 0.2,
    ) -> Dict[str, Any]:
        """Publish an alert to SNS with safe retries and record outcome in FogAlertRecords."""
        if not self._cfg.AWS_ENABLED or not self._cfg.SNS_EMAIL_ENABLED:
            status = "SKIPPED_AWS_DISABLED"
            self._ddb.update_alert_sns_status(
                journey_id=journey_id,
                dedupe_key=dedupe_key,
                sns_status=status,
                delivery_note="AWS SNS publishing is disabled; alert stored locally/in-table only.",
            )
            return {
                "ok": False,
                "published": False,
                "delivery_confirmed": False,
                "sns_status": status,
            }

        if not self._cfg.SNS_TOPIC_ARN:
            status = "SKIPPED_NO_TOPIC_ARN"
            self._ddb.update_alert_sns_status(
                journey_id=journey_id,
                dedupe_key=dedupe_key,
                sns_status=status,
                delivery_note="SNS_TOPIC_ARN is not configured.",
            )
            return {
                "ok": False,
                "published": False,
                "delivery_confirmed": False,
                "sns_status": status,
            }

        sns_client = self._manager.get_sns_client()
        if sns_client is None:
            status = "SKIPPED_CREDENTIALS_UNAVAILABLE"
            self._ddb.update_alert_sns_status(
                journey_id=journey_id,
                dedupe_key=dedupe_key,
                sns_status=status,
                delivery_note="AWS SNS client unavailable.",
            )
            return {
                "ok": False,
                "published": False,
                "delivery_confirmed": False,
                "sns_status": status,
            }

        max_retries = max(0, int(self._cfg.SNS_PUBLISH_MAX_RETRIES))
        last_error: Optional[str] = None

        for attempt in range(max_retries + 1):
            try:
                resp = sns_client.publish(
                    TopicArn=self._cfg.SNS_TOPIC_ARN,
                    Subject=subject[:100],
                    Message=message,
                    MessageAttributes={
                        "alert_type": {"DataType": "String", "StringValue": str(alert_type)},
                        "journey_id": {"DataType": "String", "StringValue": str(journey_id)},
                    },
                )
                msg_id = resp.get("MessageId")
                pub_ts = _utc_now_iso()
                self._ddb.update_alert_sns_status(
                    journey_id=journey_id,
                    dedupe_key=dedupe_key,
                    sns_status="PUBLISHED_TO_SNS",
                    sns_message_id=msg_id,
                    published_at=pub_ts,
                    delivery_note=DELIVERY_NOTE_PUBLISHED,
                )
                return {
                    "ok": True,
                    "published": True,
                    "delivery_confirmed": False,
                    "sns_status": "PUBLISHED_TO_SNS",
                    "sns_message_id": msg_id,
                    "published_at": pub_ts,
                    "delivery_note": DELIVERY_NOTE_PUBLISHED,
                }
            except (ClientError, BotoCoreError, Exception) as exc:
                last_error = _safe_sns_error(exc)
                logger.warning(
                    "SNS publish attempt %d/%d failed for %s: %s",
                    attempt + 1,
                    max_retries + 1,
                    journey_id,
                    last_error,
                )
                if attempt < max_retries and retry_delay_sec > 0:
                    time.sleep(retry_delay_sec * (attempt + 1))

        self._ddb.update_alert_sns_status(
            journey_id=journey_id,
            dedupe_key=dedupe_key,
            sns_status="FAILED",
            sns_error=last_error or "Unknown SNS publish failure",
            delivery_note="SNS publish failed after retries; no email was dispatched.",
        )
        return {
            "ok": False,
            "published": False,
            "delivery_confirmed": False,
            "sns_status": "FAILED",
            "error": last_error,
        }


def _safe_sns_error(exc: Exception) -> str:
    if isinstance(exc, ClientError):
        err = exc.response.get("Error", {})
        return f"{err.get('Code', 'ClientError')}: {err.get('Message', str(exc))}"
    return str(exc)


sns_notification_service = SNSNotificationService()
