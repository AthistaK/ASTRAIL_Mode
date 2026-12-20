"""Optional AWS integration layer for future cloud deployment.

Local DEMO MODE has ZERO dependency on AWS credentials or services.
Configure environment variables below only when deploying to AWS.
"""

import os
from typing import Any, Dict


def get_aws_readiness_status() -> Dict[str, Any]:
    region = os.environ.get("AWS_REGION", "")
    has_creds = bool(os.environ.get("AWS_ACCESS_KEY_ID") and os.environ.get("AWS_SECRET_ACCESS_KEY"))
    scheduler_arn = os.environ.get("FOG_EVENTBRIDGE_ROLE_ARN", "")
    dynamodb_table = os.environ.get("FOG_DYNAMODB_TABLE", "")
    sns_topic = os.environ.get("FOG_SNS_TOPIC_ARN", "")
    lambda_fn = os.environ.get("FOG_LAMBDA_PROCESSOR_NAME", "")

    return {
        "aws_active": False,
        "local_mode": True,
        "region_configured": bool(region),
        "credentials_present": has_creds,
        "services": {
            "eventbridge_scheduler": {
                "purpose": "Schedule T-60 min and T-5 min journey departure reminders.",
                "env_var": "FOG_EVENTBRIDGE_ROLE_ARN",
                "configured": bool(scheduler_arn),
            },
            "lambda_processor": {
                "purpose": "Serverless event processor for incoming delay & platform alerts.",
                "env_var": "FOG_LAMBDA_PROCESSOR_NAME",
                "configured": bool(lambda_fn),
            },
            "dynamodb_state": {
                "purpose": "Optional cloud persistence replacing local SQLite for multi-region scale.",
                "env_var": "FOG_DYNAMODB_TABLE",
                "configured": bool(dynamodb_table),
            },
            "sns_notifications": {
                "purpose": "Opt-in verified SMS dispatch channel (never active in Demo Mode).",
                "env_var": "FOG_SNS_TOPIC_ARN",
                "configured": bool(sns_topic),
            },
        },
        "note": "Running completely locally on SQLite with zero AWS dependencies.",
    }
