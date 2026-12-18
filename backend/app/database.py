"""SQLite database layer structured for straightforward PostgreSQL migration.

Replace the connection/placeholder layer with SQLAlchemy + psycopg when migrating
to PostgreSQL in production.
"""

from datetime import datetime, timezone
import os
import sqlite3
from typing import Any, Dict

DB_PATH = os.environ.get(
    "FOG_MODE_DB_PATH",
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "fog_mode.db"),
)

DEFAULT_DELAY_MINUTES = 40


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables and seed default single-passenger journey state if missing."""
    conn = get_connection()
    try:
        cur = conn.cursor()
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
                ("Traveller", DEFAULT_DELAY_MINUTES, _now_iso()),
            )
        conn.commit()
    finally:
        conn.close()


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


def update_delay(delay_minutes: int, risk_level: str, remaining_buffer: int, event_type: str = "simulate") -> Dict[str, Any]:
    clamped = max(0, min(120, int(delay_minutes)))
    now = _now_iso()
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
    values = []
    for k, v in fields.items():
        sql_parts.append(f"{k} = ?")
        values.append(int(v) if isinstance(v, bool) else v)

    sql_parts.append("updated_at = ?")
    values.append(_now_iso())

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
    now = _now_iso()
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
