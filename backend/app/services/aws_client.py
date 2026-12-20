"""Reusable AWS SDK (boto3) client initialization and health-check foundation.

Supports standard boto3 credential resolution (environment variables, shared
credentials/config files, or IAM roles) without ever hardcoding secrets or
exposing credentials to clients. Safely falls back to local SQLite mode when
AWS_ENABLED is false or credentials are unavailable.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional

from app.config import Settings, settings as default_settings

try:
    import boto3
    from botocore.config import Config as BotoConfig
    from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

    BOTO3_AVAILABLE = True
except ImportError:  # pragma: no cover - handled gracefully if boto3 missing
    boto3 = None  # type: ignore[assignment]
    BotoConfig = None  # type: ignore[assignment]
    BotoCoreError = Exception  # type: ignore[misc, assignment]
    ClientError = Exception  # type: ignore[misc, assignment]
    NoCredentialsError = Exception  # type: ignore[misc, assignment]
    BOTO3_AVAILABLE = False

logger = logging.getLogger("fog_mode.aws")

_DEFAULT_BOTO_CONFIG = (
    BotoConfig(connect_timeout=3, read_timeout=5, retries={"max_attempts": 1})
    if BOTO3_AVAILABLE and BotoConfig is not None
    else None
)


class AWSClientManager:
    """Manages lazy, reusable boto3 sessions and service clients."""

    def __init__(self, cfg: Optional[Settings] = None) -> None:
        self._cfg = cfg or default_settings
        self._session: Any = None
        self._clients: Dict[str, Any] = {}
        self._resources: Dict[str, Any] = {}

    def reset(self, cfg: Optional[Settings] = None) -> None:
        """Clear cached session/clients (useful in tests or config reloads)."""
        if cfg is not None:
            self._cfg = cfg
        self._session = None
        self._clients.clear()
        self._resources.clear()

    @property
    def is_enabled(self) -> bool:
        return bool(self._cfg.AWS_ENABLED)

    def get_session(self) -> Optional[Any]:
        """Build or return a boto3 Session using standard credential resolution."""
        if not self.is_enabled or not BOTO3_AVAILABLE or boto3 is None:
            return None
        if self._session is not None:
            return self._session

        session_kwargs: Dict[str, Any] = {"region_name": self._cfg.AWS_REGION}
        if self._cfg.AWS_ACCESS_KEY_ID and self._cfg.AWS_SECRET_ACCESS_KEY:
            session_kwargs["aws_access_key_id"] = self._cfg.AWS_ACCESS_KEY_ID
            session_kwargs["aws_secret_access_key"] = self._cfg.AWS_SECRET_ACCESS_KEY
            if self._cfg.AWS_SESSION_TOKEN:
                session_kwargs["aws_session_token"] = self._cfg.AWS_SESSION_TOKEN

        self._session = boto3.Session(**session_kwargs)
        return self._session

    def has_credentials(self) -> bool:
        """Return True if boto3 can resolve credentials without making network calls."""
        session = self.get_session()
        if session is None:
            return False
        try:
            creds = session.get_credentials()
            if creds is None:
                return False
            frozen = creds.get_frozen_credentials()
            return bool(frozen.access_key and frozen.secret_key)
        except Exception:
            return False

    def get_client(self, service_name: str) -> Optional[Any]:
        """Return a reusable boto3 client, or None if AWS is disabled/unavailable."""
        if not self.is_enabled or not self.has_credentials():
            return None
        if service_name in self._clients:
            return self._clients[service_name]

        session = self.get_session()
        if session is None:
            return None
        kwargs: Dict[str, Any] = {}
        if _DEFAULT_BOTO_CONFIG is not None:
            kwargs["config"] = _DEFAULT_BOTO_CONFIG
        client = session.client(service_name, **kwargs)
        self._clients[service_name] = client
        return client

    def get_resource(self, service_name: str) -> Optional[Any]:
        """Return a reusable boto3 resource, or None if AWS is disabled/unavailable."""
        if not self.is_enabled or not self.has_credentials():
            return None
        if service_name in self._resources:
            return self._resources[service_name]

        session = self.get_session()
        if session is None:
            return None
        kwargs: Dict[str, Any] = {}
        if _DEFAULT_BOTO_CONFIG is not None:
            kwargs["config"] = _DEFAULT_BOTO_CONFIG
        resource = session.resource(service_name, **kwargs)
        self._resources[service_name] = resource
        return resource

    def get_dynamodb_client(self) -> Optional[Any]:
        return self.get_client("dynamodb")

    def get_dynamodb_resource(self) -> Optional[Any]:
        return self.get_resource("dynamodb")

    def get_sns_client(self) -> Optional[Any]:
        return self.get_client("sns")

    def get_sts_client(self) -> Optional[Any]:
        return self.get_client("sts")


aws_clients = AWSClientManager()


def check_aws_health(manager: Optional[AWSClientManager] = None, cfg: Optional[Settings] = None) -> Dict[str, Any]:
    """Perform a safe, non-destructive AWS connectivity and resource readiness check.

    Never raises and never fabricates a successful connection when AWS is disabled
    or credentials are missing/invalid.
    """
    active_cfg = cfg or (manager._cfg if manager is not None else default_settings)
    active_manager = manager or (AWSClientManager(active_cfg) if cfg is not None else aws_clients)

    table_names = active_cfg.dynamodb_tables
    sns_topic_name = active_cfg.SNS_TOPIC_NAME
    sns_topic_arn = active_cfg.SNS_TOPIC_ARN

    base_dynamodb = {
        key: {"table_name": name, "configured": bool(name), "ready": False, "status": "not_checked"}
        for key, name in table_names.items()
    }
    base_sns = {
        "topic_name": sns_topic_name,
        "topic_arn_configured": bool(sns_topic_arn),
        "ready": False,
        "status": "not_checked",
    }

    if not active_cfg.AWS_ENABLED:
        return {
            "enabled": False,
            "connected": False,
            "status": "disabled",
            "local_fallback": True,
            "sdk_available": BOTO3_AVAILABLE,
            "region": active_cfg.AWS_REGION,
            "credentials_available": False,
            "dynamodb": {"ready": False, "tables": base_dynamodb},
            "sns": base_sns,
            "note": "AWS integration is disabled (AWS_ENABLED=false). Running on local SQLite.",
        }

    if not BOTO3_AVAILABLE:
        return {
            "enabled": True,
            "connected": False,
            "status": "sdk_missing",
            "local_fallback": True,
            "sdk_available": False,
            "region": active_cfg.AWS_REGION,
            "credentials_available": False,
            "dynamodb": {"ready": False, "tables": base_dynamodb},
            "sns": base_sns,
            "note": "boto3 is not installed. Falling back to local SQLite.",
        }

    if not active_manager.has_credentials():
        return {
            "enabled": True,
            "connected": False,
            "status": "credentials_unavailable",
            "local_fallback": True,
            "sdk_available": True,
            "region": active_cfg.AWS_REGION,
            "credentials_available": False,
            "dynamodb": {"ready": False, "tables": base_dynamodb},
            "sns": base_sns,
            "note": "AWS_ENABLED=true but no AWS credentials were found. Falling back to local SQLite.",
        }

    sts_verified = False
    sts_error: Optional[str] = None
    sts_client = active_manager.get_sts_client()
    if sts_client is not None:
        try:
            sts_client.get_caller_identity()
            sts_verified = True
        except (ClientError, BotoCoreError, NoCredentialsError) as exc:
            sts_error = _safe_boto_error(exc)
            logger.warning("AWS STS health check failed: %s", sts_error)

    if not sts_verified:
        return {
            "enabled": True,
            "connected": False,
            "status": "connection_failed",
            "local_fallback": True,
            "sdk_available": True,
            "region": active_cfg.AWS_REGION,
            "credentials_available": True,
            "dynamodb": {"ready": False, "tables": base_dynamodb},
            "sns": base_sns,
            "error": sts_error or "Unable to verify AWS caller identity.",
            "note": "AWS credentials could not be verified. Falling back to local SQLite.",
        }

    # Check DynamoDB tables
    ddb_client = active_manager.get_dynamodb_client()
    all_tables_ready = True
    for key, table_name in table_names.items():
        if ddb_client is None:
            base_dynamodb[key]["status"] = "client_unavailable"
            all_tables_ready = False
            continue
        try:
            resp = ddb_client.describe_table(TableName=table_name)
            table_status = resp.get("Table", {}).get("TableStatus", "UNKNOWN")
            is_active = table_status == "ACTIVE"
            base_dynamodb[key].update({"ready": is_active, "status": table_status})
            if not is_active:
                all_tables_ready = False
        except (ClientError, BotoCoreError) as exc:
            err_msg = _safe_boto_error(exc)
            base_dynamodb[key].update({"ready": False, "status": "error", "error": err_msg})
            all_tables_ready = False

    # Check SNS topic
    sns_client = active_manager.get_sns_client()
    if not sns_topic_arn:
        base_sns["status"] = "arn_not_configured"
    elif sns_client is None:
        base_sns["status"] = "client_unavailable"
    else:
        try:
            sns_client.get_topic_attributes(TopicArn=sns_topic_arn)
            base_sns.update({"ready": True, "status": "ACTIVE"})
        except (ClientError, BotoCoreError) as exc:
            base_sns.update({"ready": False, "status": "error", "error": _safe_boto_error(exc)})

    overall_ready = sts_verified and all_tables_ready and bool(base_sns["ready"])
    return {
        "enabled": True,
        "connected": True,
        "status": "connected" if overall_ready else "degraded",
        "local_fallback": not overall_ready,
        "sdk_available": True,
        "region": active_cfg.AWS_REGION,
        "credentials_available": True,
        "dynamodb": {"ready": all_tables_ready, "tables": base_dynamodb},
        "sns": base_sns,
        "note": (
            "AWS connection verified and all configured DynamoDB/SNS resources are ready."
            if overall_ready
            else "AWS credentials verified, but one or more DynamoDB tables or SNS topic need setup."
        ),
    }


def _safe_boto_error(exc: Exception) -> str:
    """Return a concise, credential-free error string from botocore exceptions."""
    if isinstance(exc, ClientError):
        err = exc.response.get("Error", {})
        code = err.get("Code", "ClientError")
        message = err.get("Message", str(exc))
        return f"{code}: {message}"
    return str(exc)
