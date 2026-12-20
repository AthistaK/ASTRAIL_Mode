"""AWS readiness & status summary (backed by centralized config & boto3 health foundation).

Local SQLite mode remains the default and has zero dependency on AWS credentials.
"""

from typing import Any, Dict, Optional

from app.config import Settings, settings as default_settings
from app.services.aws_client import AWSClientManager, BOTO3_AVAILABLE, aws_clients


def get_aws_readiness_status(
    cfg: Optional[Settings] = None,
    manager: Optional[AWSClientManager] = None,
) -> Dict[str, Any]:
    """Return non-secret AWS configuration and readiness status for backend/UI diagnostics."""
    active_cfg = cfg or default_settings
    active_manager = manager or (AWSClientManager(active_cfg) if cfg is not None else aws_clients)

    aws_enabled = bool(active_cfg.AWS_ENABLED)
    has_creds = active_manager.has_credentials() if aws_enabled else False
    aws_active = aws_enabled and BOTO3_AVAILABLE and has_creds

    tables = active_cfg.dynamodb_tables
    sns_arn_configured = bool(active_cfg.SNS_TOPIC_ARN)

    return {
        "aws_active": aws_active,
        "aws_enabled": aws_enabled,
        "local_mode": not aws_active,
        "sdk_available": BOTO3_AVAILABLE,
        "region": active_cfg.AWS_REGION,
        "region_configured": bool(active_cfg.AWS_REGION),
        "credentials_present": has_creds,
        "services": {
            "dynamodb_journeys": {
                "purpose": f"Store passenger journeys ({tables['journeys']}).",
                "env_var": "DYNAMODB_TABLE_JOURNEYS",
                "configured": bool(tables["journeys"]),
            },
            "dynamodb_train_updates": {
                "purpose": f"Store train delay & platform updates ({tables['train_updates']}).",
                "env_var": "DYNAMODB_TABLE_TRAIN_UPDATES",
                "configured": bool(tables["train_updates"]),
            },
            "dynamodb_risk_assessments": {
                "purpose": f"Store connection risk assessments ({tables['risk_assessments']}).",
                "env_var": "DYNAMODB_TABLE_RISK_ASSESSMENTS",
                "configured": bool(tables["risk_assessments"]),
            },
            "dynamodb_alert_records": {
                "purpose": f"Store alert dispatch records ({tables['alert_records']}).",
                "env_var": "DYNAMODB_TABLE_ALERT_RECORDS",
                "configured": bool(tables["alert_records"]),
            },
            "sns_notifications": {
                "purpose": f"Publish alerts to SNS topic '{active_cfg.SNS_TOPIC_NAME}'.",
                "env_var": "SNS_TOPIC_ARN",
                "configured": sns_arn_configured,
            },
        },
        "note": (
            "AWS SDK configured and credentials resolved."
            if aws_active
            else "Running locally on SQLite with safe AWS fallback."
        ),
    }
