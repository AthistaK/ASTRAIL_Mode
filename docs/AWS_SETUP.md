# FOG MODE — AWS Setup Guide (Phase 1)

This guide explains how to configure optional AWS integration (**DynamoDB** + **SNS**) for the FOG MODE FastAPI backend.

- **Local-first default:** When `AWS_ENABLED=false` (or credentials are absent), FOG MODE runs completely on local SQLite with zero AWS dependency.
- **No paid compute/orchestration:** This architecture uses only **DynamoDB** and **SNS** from the FastAPI backend—no Lambda, EventBridge, or EC2 instances are required.
- **Security:** AWS credentials are used **only** in the Python backend via `boto3`. Never place AWS credentials in `frontend/` or `VITE_*` variables.

---

## 1. Environment Configuration

Copy `backend/.env.example` to `backend/.env` (never commit `backend/.env` to Git):

```bash
cp backend/.env.example backend/.env
```

Set the AWS variables in `backend/.env` (or export them in your shell / IAM role):

```ini
AWS_ENABLED=true
AWS_REGION=ap-south-1

# Leave blank if using ~/.aws/credentials or an IAM role
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_SESSION_TOKEN=

# DynamoDB Tables
DYNAMODB_TABLE_JOURNEYS=FogJourneys
DYNAMODB_TABLE_TRAIN_UPDATES=FogTrainUpdates
DYNAMODB_TABLE_RISK_ASSESSMENTS=FogRiskAssessments
DYNAMODB_TABLE_ALERT_RECORDS=FogAlertRecords

# SNS Alerts Topic
SNS_TOPIC_NAME=fog-mode-alerts
SNS_TOPIC_ARN=arn:aws:sns:ap-south-1:123456789012:fog-mode-alerts
```

### Standard Credential Resolution Order
`boto3` resolves credentials automatically in this order:
1. `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (and optional `AWS_SESSION_TOKEN`) environment variables
2. Shared credentials file (`~/.aws/credentials`) and config (`~/.aws/config`)
3. IAM role (when running in an IAM-attached environment)

---

## 2. IAM Permissions (Least Privilege)

Create an IAM user (for local dev) or IAM role with **only** the permissions needed for the four DynamoDB tables, the `fog-mode-alerts` SNS topic, and `sts:GetCallerIdentity` (used by health checks).

Replace `<REGION>` (e.g., `ap-south-1`) and `<ACCOUNT_ID>` with your AWS account ID:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "FogModeStsHealthCheck",
      "Effect": "Allow",
      "Action": [
        "sts:GetCallerIdentity"
      ],
      "Resource": "*"
    },
    {
      "Sid": "FogModeDynamoDBTables",
      "Effect": "Allow",
      "Action": [
        "dynamodb:DescribeTable",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan"
      ],
      "Resource": [
        "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/FogJourneys",
        "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/FogTrainUpdates",
        "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/FogRiskAssessments",
        "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/FogAlertRecords"
      ]
    },
    {
      "Sid": "FogModeSnsAlerts",
      "Effect": "Allow",
      "Action": [
        "sns:GetTopicAttributes",
        "sns:Publish"
      ],
      "Resource": "arn:aws:sns:<REGION>:<ACCOUNT_ID>:fog-mode-alerts"
    }
  ]
}
```

---

## 3. DynamoDB Table Creation & Exact Schemas

Create the four DynamoDB tables in your chosen `AWS_REGION` (e.g., `ap-south-1`). To stay within AWS Free Tier, you can use **Provisioned** capacity (e.g., 5 RCU / 5 WCU, within the 25 RCU / 25 WCU free-tier allowance) or **On-Demand** (`PAY_PER_REQUEST`) for low/zero idle traffic.

### Exact Table Schemas & GSIs

| Table Name | Partition Key (PK) | Sort Key (SK) | Global Secondary Indexes (GSIs) | Key Attributes Stored |
|---|---|---|---|---|
| `FogJourneys` | `journey_id` (`S`) | — | `passenger-journeys-index` (`passenger_id` `S`, `created_at` `S`)<br>`monitoring-schedule-index` (`monitoring_status` `S`, `next_check_at` `S`) | `journey_id`, `passenger_id`, `title`, `legs`, `monitoring_status`, `next_check_at`, `is_demo`, `data_source`, `version`, `created_at`, `updated_at` |
| `FogTrainUpdates` | `train_number` (`S`) | `observed_at` (`S`) | `journey-updates-index` (`journey_id` `S`, `observed_at` `S`) | `train_number`, `observed_at`, `journey_id`, `delay_minutes`, `estimated_arrival`, `departure`, `platform`, `source`, `confidence`, `created_at` |
| `FogRiskAssessments` | `journey_id` (`S`) | `assessed_at` (`S`) | `risk-level-index` (`risk_level` `S`, `assessed_at` `S`) | `journey_id`, `assessed_at`, `assessment_id`, `passenger_id`, `safety_margin_min`, `risk_level`, `connection_missed`, `delay_minutes`, `factors`, `created_at` |
| `FogAlertRecords` | `journey_id` (`S`) | `dedupe_key` (`S`) | `passenger-alerts-index` (`passenger_id` `S`, `created_at` `S`) | `journey_id`, `dedupe_key`, `alert_id`, `passenger_id`, `alert_type`, `severity`, `title`, `message`, `language`, `sns_status`, `sns_message_id`, `sns_error`, `created_at`, `updated_at` |

### Example AWS CLI Commands

```bash
REGION=ap-south-1

# 1. FogJourneys (with passenger-journeys-index & monitoring-schedule-index)
aws dynamodb create-table \
  --region $REGION \
  --table-name FogJourneys \
  --attribute-definitions \
    AttributeName=journey_id,AttributeType=S \
    AttributeName=passenger_id,AttributeType=S \
    AttributeName=created_at,AttributeType=S \
    AttributeName=monitoring_status,AttributeType=S \
    AttributeName=next_check_at,AttributeType=S \
  --key-schema AttributeName=journey_id,KeyType=HASH \
  --global-secondary-indexes '[
    {
      "IndexName": "passenger-journeys-index",
      "KeySchema": [
        {"AttributeName": "passenger_id", "KeyType": "HASH"},
        {"AttributeName": "created_at", "KeyType": "RANGE"}
      ],
      "Projection": {"ProjectionType": "ALL"}
    },
    {
      "IndexName": "monitoring-schedule-index",
      "KeySchema": [
        {"AttributeName": "monitoring_status", "KeyType": "HASH"},
        {"AttributeName": "next_check_at", "KeyType": "RANGE"}
      ],
      "Projection": {"ProjectionType": "ALL"}
    }
  ]' \
  --billing-mode PAY_PER_REQUEST

# 2. FogTrainUpdates (with journey-updates-index)
aws dynamodb create-table \
  --region $REGION \
  --table-name FogTrainUpdates \
  --attribute-definitions \
    AttributeName=train_number,AttributeType=S \
    AttributeName=observed_at,AttributeType=S \
    AttributeName=journey_id,AttributeType=S \
  --key-schema \
    AttributeName=train_number,KeyType=HASH \
    AttributeName=observed_at,KeyType=RANGE \
  --global-secondary-indexes '[
    {
      "IndexName": "journey-updates-index",
      "KeySchema": [
        {"AttributeName": "journey_id", "KeyType": "HASH"},
        {"AttributeName": "observed_at", "KeyType": "RANGE"}
      ],
      "Projection": {"ProjectionType": "ALL"}
    }
  ]' \
  --billing-mode PAY_PER_REQUEST

# 3. FogRiskAssessments (with risk-level-index)
aws dynamodb create-table \
  --region $REGION \
  --table-name FogRiskAssessments \
  --attribute-definitions \
    AttributeName=journey_id,AttributeType=S \
    AttributeName=assessed_at,AttributeType=S \
    AttributeName=risk_level,AttributeType=S \
  --key-schema \
    AttributeName=journey_id,KeyType=HASH \
    AttributeName=assessed_at,KeyType=RANGE \
  --global-secondary-indexes '[
    {
      "IndexName": "risk-level-index",
      "KeySchema": [
        {"AttributeName": "risk_level", "KeyType": "HASH"},
        {"AttributeName": "assessed_at", "KeyType": "RANGE"}
      ],
      "Projection": {"ProjectionType": "ALL"}
    }
  ]' \
  --billing-mode PAY_PER_REQUEST

# 4. FogAlertRecords (with passenger-alerts-index)
aws dynamodb create-table \
  --region $REGION \
  --table-name FogAlertRecords \
  --attribute-definitions \
    AttributeName=journey_id,AttributeType=S \
    AttributeName=dedupe_key,AttributeType=S \
    AttributeName=passenger_id,AttributeType=S \
    AttributeName=created_at,AttributeType=S \
  --key-schema \
    AttributeName=journey_id,KeyType=HASH \
    AttributeName=dedupe_key,KeyType=RANGE \
  --global-secondary-indexes '[
    {
      "IndexName": "passenger-alerts-index",
      "KeySchema": [
        {"AttributeName": "passenger_id", "KeyType": "HASH"},
        {"AttributeName": "created_at", "KeyType": "RANGE"}
      ],
      "Projection": {"ProjectionType": "ALL"}
    }
  ]' \
  --billing-mode PAY_PER_REQUEST
```

---

## 4. SNS Topic & Email Subscription Confirmation

1. **Create the Standard SNS topic** named `fog-mode-alerts`:
   ```bash
   aws sns create-topic --region ap-south-1 --name fog-mode-alerts
   ```
   Copy the returned `TopicArn` into `SNS_TOPIC_ARN` in `backend/.env`.

2. **Subscribe an email address** (for alert delivery testing):
   ```bash
   aws sns subscribe \
     --region ap-south-1 \
     --topic-arn arn:aws:sns:ap-south-1:<ACCOUNT_ID>:fog-mode-alerts \
     --protocol email \
     --notification-endpoint your-email@example.com
   ```
   *(You can also do this in the AWS Console under **Amazon SNS → Topics → fog-mode-alerts → Create subscription**.)*

3. **Confirm the subscription (required):**
   - AWS SNS sends an email with subject **"AWS Notification - Subscription Confirmation"** to `your-email@example.com`.
   - Open the email and click **"Confirm subscription"**.
   - Until confirmed, the subscription remains in `PendingConfirmation` status and will not receive published alerts.
   - Verified users can also trigger this from the backend endpoint `POST /api/v2/notifications/sns/subscribe-email`.

4. **Email-first & SMS policy:**
   - `SNS_EMAIL_ENABLED=true` is the default channel when AWS is enabled.
   - `FogAlertRecords` records `sns_status="PUBLISHED_TO_SNS"` when AWS SNS accepts a publish request; this does **not** guarantee end-user inbox delivery unless the email subscription is confirmed.
   - **SMS via SNS is optional and disabled by default (`SNS_SMS_ENABLED=false`)** because SMS messages may incur AWS charges and require additional AWS SNS SMS sandbox/origination configuration.

---

## 5. Verify Backend Connection Health

Start the backend (`uvicorn app.main:app --reload --port 8000`) and check:

- `GET http://localhost:8000/health` — fast app health + `aws_enabled` flag
- `GET http://localhost:8000/api/aws/health` — verifies STS caller identity, all 4 DynamoDB tables (`ACTIVE`), and the `fog-mode-alerts` SNS topic
- `GET http://localhost:8000/api/demo/aws-status` — backward-compatible readiness summary for the frontend
- `GET http://localhost:8000/api/monitoring/status` — background journey monitoring worker status, cycle counts, and configured intervals

---

## 6. Automated Background Journey Monitoring (Phase 3)

FOG MODE runs a continuous Python background monitoring worker without Lambda or EventBridge:

- **Integrated mode (default):** Starts automatically with FastAPI (`uvicorn app.main:app --port 8000`) when `MONITOR_ENABLED=true`. Synchronous `boto3` calls execute inside `asyncio.to_thread` so FastAPI request handling stays non-blocking.
- **Standalone worker mode:** Can also be run as a dedicated process:
  ```powershell
  cd backend
  python -m app.services.monitoring_worker
  ```
- **Risk-based dynamic intervals** (configurable via `.env`):
  - `LOW`: 15 minutes (`MONITOR_INTERVAL_LOW_SEC=900`)
  - `MEDIUM`: 5 minutes (`MONITOR_INTERVAL_MEDIUM_SEC=300`)
  - `HIGH`: 1 minute (`MONITOR_INTERVAL_HIGH_SEC=60`)
  - `CRITICAL`: immediate evaluation (`MONITOR_INTERVAL_CRITICAL_SEC=0`)
  - `COMPLETED`: stops monitoring (`monitoring_status="COMPLETED"`)
- **Important operational note:** Because the worker runs continuously inside the backend/worker host process (without Lambda/EventBridge), **monitoring pauses if the host stops, crashes, or enters sleep/hibernation**. When the process restarts, overdue journeys (`next_check_at <= now`) and expired DynamoDB lease locks (`lock_expires_at <= now`) are recovered automatically.
