"""Relational SQLite database layer for FOG MODE 2.0.

Preserves existing v1 tables (`journey_state`, `simulation_events`) while adding
normalized relational tables for users, OTP auth, sessions, multi-stop journeys,
ticket extractions, notifications, notification preferences, and trusted contacts.

Structured for straightforward migration to PostgreSQL.
"""

from datetime import datetime, timezone
import json
import sqlite3
from typing import Any, Dict, List, Optional

from app.config import settings

DB_PATH = settings.DB_PATH
DEFAULT_DELAY_MINUTES = 40


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def init_db() -> None:
    """Create all v1 and v2 tables idempotently and seed legacy demo state."""
    conn = get_connection()
    try:
        cur = conn.cursor()

        # --- Preserved v1 tables ---
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS journey_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                passenger_name TEXT NOT NULL DEFAULT 'Traveller',
                first_train_delay_min INTEGER NOT NULL DEFAULT 40,
                language TEXT NOT NULL DEFAULT 'en',
                notifications_enabled INTEGER NOT NULL DEFAULT 1,
                risk_alerts INTEGER NOT NULL DEFAULT 1,
                delay_alerts INTEGER NOT NULL DEFAULT 1,
                recovery_suggestions INTEGER NOT NULL DEFAULT 1,
                demo_mode INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS simulation_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                delay_minutes INTEGER NOT NULL,
                risk_level TEXT NOT NULL,
                remaining_buffer_min INTEGER NOT NULL,
                event_type TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute("SELECT COUNT(*) AS cnt FROM journey_state WHERE id = 1")
        if cur.fetchone()["cnt"] == 0:
            cur.execute(
                """
                INSERT INTO journey_state (
                    id, passenger_name, first_train_delay_min, language,
                    notifications_enabled, risk_alerts, delay_alerts,
                    recovery_suggestions, demo_mode, updated_at
                ) VALUES (1, ?, ?, 'en', 1, 1, 1, 1, 1, ?)
                """,
                ("Traveller", DEFAULT_DELAY_MINUTES, now_iso()),
            )

        # --- FOG MODE 2.0 relational tables ---
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                phone_e164 TEXT NOT NULL UNIQUE,
                full_name TEXT NOT NULL DEFAULT 'Traveller',
                preferred_language TEXT NOT NULL DEFAULT 'en',
                onboarding_completed INTEGER NOT NULL DEFAULT 0,
                tutorial_completed INTEGER NOT NULL DEFAULT 0,
                accessibility_large_text INTEGER NOT NULL DEFAULT 0,
                accessibility_high_contrast INTEGER NOT NULL DEFAULT 0,
                accessibility_voice_alerts INTEGER NOT NULL DEFAULT 0,
                is_verified INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        # Idempotent migration for existing databases missing newer columns
        cols = {r["name"] for r in cur.execute("PRAGMA table_info(users)").fetchall()}
        if "tutorial_completed" not in cols:
            cur.execute("ALTER TABLE users ADD COLUMN tutorial_completed INTEGER NOT NULL DEFAULT 0")
        if "is_guest" not in cols:
            cur.execute("ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0")
        if "contact_phone_masked" not in cols:
            cur.execute("ALTER TABLE users ADD COLUMN contact_phone_masked TEXT")

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS otp_challenges (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                phone_e164 TEXT NOT NULL,
                otp_hash TEXT NOT NULL,
                purpose TEXT NOT NULL DEFAULT 'login',
                expires_at TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                max_attempts INTEGER NOT NULL DEFAULT 5,
                consumed INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute("CREATE INDEX IF NOT EXISTS idx_otp_phone ON otp_challenges (phone_e164, created_at)")

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
            """
        )

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS journeys (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                title TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 1,
                data_source TEXT NOT NULL DEFAULT 'USER_ENTERED',
                monitoring_status TEXT NOT NULL DEFAULT 'ACTIVE',
                last_checked_at TEXT,
                next_check_at TEXT,
                share_token TEXT UNIQUE,
                share_enabled INTEGER NOT NULL DEFAULT 0,
                share_consent_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
            """
        )

        # Idempotent migration for existing SQLite databases missing monitoring columns
        j_cols = {r["name"] for r in cur.execute("PRAGMA table_info(journeys)").fetchall()}
        if "monitoring_status" not in j_cols:
            cur.execute("ALTER TABLE journeys ADD COLUMN monitoring_status TEXT NOT NULL DEFAULT 'ACTIVE'")
        if "last_checked_at" not in j_cols:
            cur.execute("ALTER TABLE journeys ADD COLUMN last_checked_at TEXT")
        if "next_check_at" not in j_cols:
            cur.execute("ALTER TABLE journeys ADD COLUMN next_check_at TEXT")

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS journey_legs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                journey_id INTEGER NOT NULL,
                leg_order INTEGER NOT NULL,
                pnr_number TEXT,
                train_number TEXT NOT NULL,
                train_name TEXT NOT NULL,
                origin TEXT NOT NULL,
                destination TEXT NOT NULL,
                boarding_station TEXT,
                journey_date TEXT,
                scheduled_departure TEXT NOT NULL,
                scheduled_arrival TEXT NOT NULL,
                departure_min INTEGER NOT NULL,
                arrival_min INTEGER NOT NULL,
                delay_minutes INTEGER NOT NULL DEFAULT 0,
                is_cancelled INTEGER NOT NULL DEFAULT 0,
                platform TEXT,
                platform_verified INTEGER NOT NULL DEFAULT 0,
                transfer_min_required INTEGER NOT NULL DEFAULT 15,
                boarding_cutoff_min INTEGER NOT NULL DEFAULT 5,
                extraction_source TEXT NOT NULL DEFAULT 'manual',
                confidence_note TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (journey_id) REFERENCES journeys (id) ON DELETE CASCADE
            )
            """
        )

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS ticket_extractions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                journey_id INTEGER,
                file_type TEXT NOT NULL,
                file_size_bytes INTEGER NOT NULL,
                ocr_engine TEXT NOT NULL,
                ocr_status TEXT NOT NULL,
                extracted_json TEXT NOT NULL,
                missing_fields_json TEXT NOT NULL,
                original_image_retained INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
                FOREIGN KEY (journey_id) REFERENCES journeys (id) ON DELETE SET NULL
            )
            """
        )

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS notification_preferences (
                user_id INTEGER PRIMARY KEY,
                sms_enabled INTEGER NOT NULL DEFAULT 1,
                in_app_enabled INTEGER NOT NULL DEFAULT 1,
                whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
                whatsapp_consent INTEGER NOT NULL DEFAULT 0,
                email_alerts_enabled INTEGER NOT NULL DEFAULT 0,
                sns_sms_enabled INTEGER NOT NULL DEFAULT 0,
                email_address TEXT,
                sns_subscription_status TEXT DEFAULT 'not_subscribed',
                delay_updates INTEGER NOT NULL DEFAULT 1,
                risk_alerts INTEGER NOT NULL DEFAULT 1,
                critical_warnings INTEGER NOT NULL DEFAULT 1,
                platform_changes INTEGER NOT NULL DEFAULT 1,
                cancellation_alerts INTEGER NOT NULL DEFAULT 1,
                missed_connection_alerts INTEGER NOT NULL DEFAULT 1,
                alternative_suggestions INTEGER NOT NULL DEFAULT 1,
                recovery_updates INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
            """
        )

        # Idempotent migration for existing SQLite databases missing SNS preference columns
        np_cols = {r["name"] for r in cur.execute("PRAGMA table_info(notification_preferences)").fetchall()}
        if "email_alerts_enabled" not in np_cols:
            cur.execute("ALTER TABLE notification_preferences ADD COLUMN email_alerts_enabled INTEGER NOT NULL DEFAULT 0")
        if "sns_sms_enabled" not in np_cols:
            cur.execute("ALTER TABLE notification_preferences ADD COLUMN sns_sms_enabled INTEGER NOT NULL DEFAULT 0")
        if "email_address" not in np_cols:
            cur.execute("ALTER TABLE notification_preferences ADD COLUMN email_address TEXT")
        if "sns_subscription_status" not in np_cols:
            cur.execute("ALTER TABLE notification_preferences ADD COLUMN sns_subscription_status TEXT DEFAULT 'not_subscribed'")

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                journey_id INTEGER,
                event_type TEXT NOT NULL,
                dedupe_key TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'info',
                channel TEXT NOT NULL,
                language TEXT NOT NULL DEFAULT 'en',
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                delivery_status TEXT NOT NULL,
                provider_name TEXT NOT NULL,
                provider_message_id TEXT,
                error_detail TEXT,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
                FOREIGN KEY (journey_id) REFERENCES journeys (id) ON DELETE SET NULL
            )
            """
        )
        cur.execute(
            "CREATE INDEX IF NOT EXISTS idx_notif_user_dedupe ON notifications (user_id, dedupe_key)"
        )

        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS trusted_contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                relationship TEXT NOT NULL DEFAULT 'Family',
                phone_e164 TEXT NOT NULL,
                consent_given INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            )
            """
        )

        conn.commit()
    finally:
        conn.close()


# --- Legacy v1 helpers (preserved intact) ---

def fetch_state() -> Dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM journey_state WHERE id = 1").fetchone()
        if row is None:
            init_db()
            row = conn.execute("SELECT * FROM journey_state WHERE id = 1").fetchone()
        return {
            "passenger_name": row["passenger_name"],
            "first_train_delay_min": int(row["first_train_delay_min"]),
            "language": row["language"],
            "notifications_enabled": bool(row["notifications_enabled"]),
            "risk_alerts": bool(row["risk_alerts"]),
            "delay_alerts": bool(row["delay_alerts"]),
            "recovery_suggestions": bool(row["recovery_suggestions"]),
            "demo_mode": bool(row["demo_mode"]),
            "updated_at": row["updated_at"],
        }
    finally:
        conn.close()


def update_delay(
    delay_minutes: int,
    risk_level: str,
    remaining_buffer: int,
    event_type: str = "simulate",
) -> Dict[str, Any]:
    clamped = max(0, min(120, int(delay_minutes)))
    now = now_iso()
    conn = get_connection()
    try:
        conn.execute(
            "UPDATE journey_state SET first_train_delay_min = ?, updated_at = ? WHERE id = 1",
            (clamped, now),
        )
        conn.execute(
            """
            INSERT INTO simulation_events (delay_minutes, risk_level, remaining_buffer_min, event_type, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (clamped, risk_level, remaining_buffer, event_type, now),
        )
        conn.commit()
    finally:
        conn.close()
    return fetch_state()


def update_settings(updates: Dict[str, Any]) -> Dict[str, Any]:
    allowed = {
        "passenger_name",
        "language",
        "notifications_enabled",
        "risk_alerts",
        "delay_alerts",
        "recovery_suggestions",
        "demo_mode",
    }
    fields = {k: v for k, v in updates.items() if k in allowed and v is not None}
    if not fields:
        return fetch_state()

    sql_parts = []
    values: List[Any] = []
    for k, v in fields.items():
        sql_parts.append(f"{k} = ?")
        values.append(int(v) if isinstance(v, bool) else v)

    sql_parts.append("updated_at = ?")
    values.append(now_iso())

    conn = get_connection()
    try:
        conn.execute(
            f"UPDATE journey_state SET {', '.join(sql_parts)} WHERE id = 1",
            tuple(values),
        )
        conn.commit()
    finally:
        conn.close()
    return fetch_state()


def reset_journey_state() -> Dict[str, Any]:
    now = now_iso()
    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE journey_state
            SET first_train_delay_min = ?,
                updated_at = ?
            WHERE id = 1
            """,
            (DEFAULT_DELAY_MINUTES, now),
        )
        conn.execute(
            """
            INSERT INTO simulation_events (delay_minutes, risk_level, remaining_buffer_min, event_type, created_at)
            VALUES (?, 'MEDIUM', 10, 'reset', ?)
            """,
            (DEFAULT_DELAY_MINUTES, now),
        )
        conn.commit()
    finally:
        conn.close()
    return fetch_state()


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
    return dict(row) if row is not None else None


def log_ticket_extraction(
    user_id: Optional[int],
    file_type: str,
    file_size_bytes: int,
    ocr_engine: str,
    ocr_status: str,
    extracted: Dict[str, Any],
    missing_fields: List[str],
    journey_id: Optional[int] = None,
) -> int:
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO ticket_extractions (
                user_id, journey_id, file_type, file_size_bytes, ocr_engine,
                ocr_status, extracted_json, missing_fields_json,
                original_image_retained, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                user_id,
                journey_id,
                file_type,
                file_size_bytes,
                ocr_engine,
                ocr_status,
                json.dumps(extracted),
                json.dumps(missing_fields),
                now_iso(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()
