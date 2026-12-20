"""Complete Demo-First SMS Simulation Engine, Connection Risk Intelligence,
Platform Transfer Intelligence, Station Progression, and Recovery Planner.

All demo state is persisted in SQLite (`demo_state`, `demo_events`,
`demo_notifications`, `demo_ticket_uploads`, `demo_risk_assessments`) so the
entire end-to-end demonstration works offline without real tickets, PNRs,
live railway APIs, or paid SMS gateways.
"""

from datetime import datetime, timezone
import json
import re
from typing import Any, Dict, List, Optional, Tuple

from app.database import get_connection
from app.services.journey_service import format_time_12h
from app.services.notification_service import get_provider_status as get_sms_provider_status
from app.services.risk_engine import parse_time_to_min
from app.services.sample_tickets import get_sample_tickets_metadata

# Configurable risk thresholds (minutes of remaining buffer)
DEFAULT_THRESHOLDS = {
    "low_above": 20,        # > 20 min -> LOW
    "moderate_min": 10,     # 10 to 20 min -> MODERATE
    "high_min": 0,          # 0 to 9 min -> HIGH
                            # < 0 min -> CRITICAL
}

SAMPLE_SMS_MESSAGES = [
    {
        "id": "sms-delay-30",
        "label": "30-min Arrival Delay",
        "text": "Your source train FM101 is running 30 minutes late. Expected arrival at Mumbai: 6:00 PM instead of 5:30 PM. This is a simulated journey update.",
    },
    {
        "id": "sms-platform-change",
        "label": "Platform Change",
        "text": "Update for connecting train FM202: departure platform changed from Platform 4 to Platform 8. Please check your transfer route. This is a simulated update.",
    },
    {
        "id": "sms-approaching",
        "label": "Approaching Departure",
        "text": "Your connecting train FM202 is scheduled to depart in 5 minutes. Please proceed to the platform immediately. This is a simulated update.",
    },
    {
        "id": "sms-delay-45",
        "label": "45-min Severe Delay",
        "text": "Your source train FM101 is running 45 minutes late. Revised arrival at Mumbai: 6:15 PM. This is a simulated update.",
    },
    {
        "id": "sms-cancel",
        "label": "Service Cancellation",
        "text": "Your connecting train FM202 has been marked cancelled in the simulated schedule. Please review Recovery Assistance options.",
    },
]

DEMO_STATIONS_ROUTE = [
    {"name": "Chennai", "code": "SRC", "leg": "source", "role": "start"},
    {"name": "Nellore", "code": "ST1", "leg": "source", "role": "stop"},
    {"name": "Vijayawada", "code": "ST2", "leg": "source", "role": "stop"},
    {"name": "Pune", "code": "ST3", "leg": "source", "role": "stop"},
    {"name": "Mumbai", "code": "INT", "leg": "interchange", "role": "interchange"},
    {"name": "Surat", "code": "ST4", "leg": "connecting", "role": "stop"},
    {"name": "Kota", "code": "ST5", "leg": "connecting", "role": "stop"},
    {"name": "Delhi", "code": "DST", "leg": "connecting", "role": "end"},
]


# Configurable simulation progression rate (route fraction per real second at 1.0x speed)
BASE_SIM_RATE_PER_SEC = 0.0085
MAX_SIM_DT_SEC = 15.0
INTERCHANGE_INDEX = 4
INTERCHANGE_PROGRESS = INTERCHANGE_INDEX / 7.0  # ~0.5714


def _now_dt() -> datetime:
    return datetime.now(timezone.utc)


def _now_iso() -> str:
    return _now_dt().isoformat()


def _parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _ensure_sim_columns(conn) -> None:
    """Idempotently migrate demo_scenarios, demo_notifications, and scheduled_notifications."""
    existing = {r["name"] for r in conn.execute("PRAGMA table_info(demo_scenarios)").fetchall()}
    additions = [
        ("sim_status", "TEXT NOT NULL DEFAULT 'running'"),
        ("sim_speed", "REAL NOT NULL DEFAULT 1.0"),
        ("route_progress", "REAL NOT NULL DEFAULT 0.14"),
        ("sim_clock_min", "REAL NOT NULL DEFAULT 660.0"),
        ("last_sim_tick_at", "TEXT"),
        ("movement_status", "TEXT NOT NULL DEFAULT 'En Route'"),
        ("last_notified_risk_level", "TEXT"),
        ("journey_started_notified", "INTEGER NOT NULL DEFAULT 0"),
    ]
    for col, ddl in additions:
        if col not in existing:
            conn.execute(f"ALTER TABLE demo_scenarios ADD COLUMN {col} {ddl}")
    conn.execute(
        "UPDATE demo_scenarios SET last_sim_tick_at = ? WHERE last_sim_tick_at IS NULL",
        (_now_iso(),),
    )

    notif_cols = {r["name"] for r in conn.execute("PRAGMA table_info(demo_notifications)").fetchall()}
    for col, ddl in [
        ("category", "TEXT NOT NULL DEFAULT 'status'"),
        ("delivery_status", "TEXT NOT NULL DEFAULT 'Generated'"),
        ("sms_provider", "TEXT NOT NULL DEFAULT 'not_configured'"),
        ("sms_delivery_note", "TEXT"),
    ]:
        if col not in notif_cols:
            conn.execute(f"ALTER TABLE demo_notifications ADD COLUMN {col} {ddl}")

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scheduled_notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sched_key TEXT NOT NULL UNIQUE,
            event_type TEXT NOT NULL,
            category TEXT NOT NULL,
            severity TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            trigger_sim_min REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            triggered_at TEXT,
            created_at TEXT NOT NULL
        )
        """
    )


def init_demo_tables() -> None:
    """Create Demo-First tables idempotently without disturbing existing auth/journey tables."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS demo_scenarios (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                mode TEXT NOT NULL DEFAULT 'DEMO',
                journey_active INTEGER NOT NULL DEFAULT 0,
                journey_title TEXT NOT NULL DEFAULT 'Chennai → Mumbai → Delhi (Demo)',
                source_json TEXT NOT NULL,
                connecting_json TEXT NOT NULL,
                source_delay_min INTEGER NOT NULL DEFAULT 0,
                source_platform TEXT,
                connecting_platform TEXT,
                connecting_platform_previous TEXT,
                connecting_cancelled INTEGER NOT NULL DEFAULT 0,
                connecting_approaching_min INTEGER,
                estimated_transfer_min INTEGER NOT NULL DEFAULT 10,
                progress_station_index INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS ticket_uploads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                reference_code TEXT NOT NULL,
                train_number TEXT NOT NULL,
                train_name TEXT NOT NULL,
                origin TEXT NOT NULL,
                destination TEXT NOT NULL,
                journey_date TEXT NOT NULL,
                scheduled_departure TEXT NOT NULL,
                scheduled_arrival TEXT NOT NULL,
                source_mode TEXT NOT NULL DEFAULT 'DEMO',
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS journey_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_key TEXT NOT NULL UNIQUE,
                train_number TEXT NOT NULL,
                event_type TEXT NOT NULL,
                summary TEXT NOT NULL,
                raw_message TEXT,
                metadata_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS risk_assessments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                risk_level TEXT NOT NULL,
                available_transfer_min INTEGER NOT NULL,
                estimated_transfer_min INTEGER NOT NULL,
                connection_buffer_min INTEGER NOT NULL,
                reason TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS demo_notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                notif_key TEXT NOT NULL UNIQUE,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                event_type TEXT NOT NULL,
                is_read INTEGER NOT NULL DEFAULT 0,
                channel TEXT NOT NULL DEFAULT 'in_app_demo',
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute("SELECT COUNT(*) AS cnt FROM demo_scenarios WHERE id = 1")
        if cur.fetchone()["cnt"] == 0:
            meta = get_sample_tickets_metadata()
            cur.execute(
                """
                INSERT INTO demo_scenarios (
                    id, mode, journey_active, journey_title, source_json, connecting_json,
                    source_delay_min, source_platform, connecting_platform,
                    connecting_platform_previous, connecting_cancelled,
                    connecting_approaching_min, estimated_transfer_min,
                    progress_station_index, updated_at
                ) VALUES (1, 'DEMO', 1, ?, ?, ?, 0, 'Platform 2', 'Platform 4', NULL, 0, NULL, 10, 2, ?)
                """,
                (
                    "Chennai → Mumbai → Delhi",
                    json.dumps(meta[0]),
                    json.dumps(meta[1]),
                    _now_iso(),
                ),
            )
        _ensure_sim_columns(conn)
        conn.commit()
    finally:
        conn.close()


def _fetch_scenario_row() -> Dict[str, Any]:
    init_demo_tables()
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM demo_scenarios WHERE id = 1").fetchone()
        return dict(row)
    finally:
        conn.close()


def _infer_category(event_type: str) -> str:
    et = (event_type or "").lower()
    if "confirm" in et or et == "journey_created":
        return "confirmation"
    if "reminder" in et or "departure_1h" in et or "departure_30m" in et or "departure_5m" in et or "approaching" in et:
        return "reminder"
    if "start" in et or "station" in et or "departed" in et or "movement" in et:
        return "movement"
    if "delay" in et:
        return "delay"
    if "platform" in et:
        return "platform"
    if "risk" in et or "cancel" in et or "missed" in et:
        return "risk"
    if "complete" in et:
        return "completion"
    if "arrival" in et or "interchange" in et:
        return "arrival"
    return "status"


def _add_demo_notification(
    notif_key: str,
    severity: str,
    title: str,
    message: str,
    event_type: str,
    category: Optional[str] = None,
) -> bool:
    """Persist an automated notification once (deduplicated by notif_key) with honest SMS status."""
    sms_st = get_sms_provider_status()
    sms_live = bool(sms_st.get("sms_live"))
    provider_name = str(sms_st.get("sms_provider") or "dev_simulated")
    # Never claim external SMS delivery unless a live provider is actually configured & confirmed
    delivery_status = "Queued" if sms_live else "Generated"
    sms_note = (
        f"Queued for SMS via {provider_name}."
        if sms_live
        else "External SMS not configured — stored in-app locally."
    )
    cat = category or _infer_category(event_type)

    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT OR IGNORE INTO demo_notifications (
                notif_key, severity, title, message, event_type, category,
                is_read, channel, delivery_status, sms_provider, sms_delivery_note, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
            """,
            (
                notif_key,
                severity,
                title,
                message,
                event_type,
                cat,
                "in_app+sms" if sms_live else "in_app",
                delivery_status,
                provider_name,
                sms_note,
                _now_iso(),
            ),
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def _schedule_journey_reminders(src: Dict[str, Any], dst: Dict[str, Any]) -> None:
    """Persist automated departure & connecting-train reminders based on ticket schedules."""
    dep_a = int(src.get("departure_min", parse_time_to_min(src["scheduled_departure"], 540)))
    arr_a = int(src.get("arrival_min", parse_time_to_min(src["scheduled_arrival"], 1050)))
    dep_b = int(dst.get("departure_min", parse_time_to_min(dst["scheduled_departure"], 1065)))
    if dep_b < arr_a - 180:
        dep_b += 1440

    src_num = src["train_number"]
    dst_num = dst["train_number"]
    origin = src["origin"]
    interchange = src["destination"]
    final_dest = dst["destination"]

    items = [
        (
            f"sched-src-60-{src_num}",
            "departure_1h",
            "reminder",
            "info",
            f"{src_num} Departs in 1 Hour",
            f"ASTRAIL REMINDER: Your train {src_num} from {origin} is scheduled to depart in 1 hour ({format_time_12h(dep_a)}). Please prepare for your journey.",
            float(dep_a - 60),
        ),
        (
            f"sched-src-30-{src_num}",
            "departure_30m",
            "reminder",
            "info",
            f"{src_num} Departs in 30 Minutes",
            f"ASTRAIL REMINDER: Your train {src_num} is scheduled to depart in 30 minutes ({format_time_12h(dep_a)}). Please proceed towards the station.",
            float(dep_a - 30),
        ),
        (
            f"sched-src-5-{src_num}",
            "departure_5m",
            "reminder",
            "warning",
            f"{src_num} Departs in 5 Minutes",
            f"ASTRAIL ALERT: Your train {src_num} is scheduled to depart in 5 minutes. Please proceed to your boarding platform.",
            float(dep_a - 5),
        ),
        (
            f"sched-dst-60-{dst_num}",
            "connecting_reminder_1h",
            "reminder",
            "info",
            f"Connecting {dst_num} in 1 Hour",
            f"ASTRAIL REMINDER: Your connecting train {dst_num} from {interchange} is scheduled to depart in 1 hour ({format_time_12h(dep_b)}).",
            float(dep_b - 60),
        ),
        (
            f"sched-dst-5-{dst_num}",
            "connecting_reminder_5m",
            "reminder",
            "warning",
            f"Connecting {dst_num} in 5 Minutes",
            f"ASTRAIL ALERT: Your connecting train {dst_num} is scheduled to depart in 5 minutes. Please proceed to the departure platform.",
            float(dep_b - 5),
        ),
        (
            f"sched-dst-dep-{dst_num}",
            "connecting_departed",
            "movement",
            "info",
            f"Connecting Train {dst_num} Departed",
            f"ASTRAIL: Your connecting train {dst_num} has departed from {interchange} towards {final_dest}.",
            float(dep_b),
        ),
    ]

    now = _now_iso()
    conn = get_connection()
    try:
        conn.execute("DELETE FROM scheduled_notifications")
        for row_item in items:
            conn.execute(
                """
                INSERT OR IGNORE INTO scheduled_notifications (
                    sched_key, event_type, category, severity, title, message,
                    trigger_sim_min, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
                """,
                (*row_item, now),
            )
        conn.commit()
    finally:
        conn.close()


def _flush_due_scheduled_notifications(sim_clock_min: float, *, connecting_cancelled: bool = False) -> None:
    """Fire any pending persistent reminders whose scheduled simulated timestamp has passed."""
    conn = get_connection()
    try:
        due = conn.execute(
            """
            SELECT id, sched_key, event_type, category, severity, title, message, trigger_sim_min
            FROM scheduled_notifications
            WHERE status = 'pending' AND trigger_sim_min <= ?
            ORDER BY trigger_sim_min ASC
            """,
            (sim_clock_min,),
        ).fetchall()
    finally:
        conn.close()

    if not due:
        return

    now = _now_iso()
    for item in due:
        if connecting_cancelled and item["event_type"].startswith("connecting_"):
            conn = get_connection()
            try:
                conn.execute("UPDATE scheduled_notifications SET status = 'cancelled' WHERE id = ?", (item["id"],))
                conn.commit()
            finally:
                conn.close()
            continue

        _add_demo_notification(
            item["sched_key"],
            item["severity"],
            item["title"],
            item["message"],
            item["event_type"],
            category=item["category"],
        )
        conn = get_connection()
        try:
            conn.execute(
                "UPDATE scheduled_notifications SET status = 'triggered', triggered_at = ? WHERE id = ?",
                (now, item["id"]),
            )
            conn.commit()
        finally:
            conn.close()


def _log_event(event_key: str, train_number: str, event_type: str, summary: str, raw_message: str = "", metadata: Optional[Dict[str, Any]] = None) -> bool:
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT OR IGNORE INTO journey_events (
                event_key, train_number, event_type, summary, raw_message, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (event_key, train_number, event_type, summary, raw_message, json.dumps(metadata or {}), _now_iso()),
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def calculate_demo_risk(row: Dict[str, Any], src: Dict[str, Any], dst: Dict[str, Any]) -> Dict[str, Any]:
    src_arr_sched = int(src.get("arrival_min", parse_time_to_min(src["scheduled_arrival"], 1050)))
    dst_dep_sched = int(dst.get("departure_min", parse_time_to_min(dst["scheduled_departure"], 1065)))
    if dst_dep_sched < src_arr_sched and (src_arr_sched - dst_dep_sched) > 180:
        dst_dep_sched += 1440

    delay = max(0, int(row["source_delay_min"]))
    predicted_src_arr = src_arr_sched + delay
    available_transfer = dst_dep_sched - predicted_src_arr
    est_transfer = max(5, int(row["estimated_transfer_min"]))
    buffer = available_transfer - est_transfer
    cancelled = bool(row["connecting_cancelled"])

    if cancelled:
        level = "CRITICAL"
        risk_pct = 100
        reason = f"Connecting train {dst['train_number']} is marked cancelled in this demo scenario."
        action = "Review alternative connecting trains and contact railway support."
    elif buffer < DEFAULT_THRESHOLDS["high_min"]:
        level = "CRITICAL"
        risk_pct = min(99, max(82, 85 + abs(buffer) // 2))
        if available_transfer < 0:
            reason = (
                f"Predicted arrival ({format_time_12h(predicted_src_arr)}) is {abs(available_transfer)} min AFTER "
                f"{dst['train_number']} departs ({format_time_12h(dst_dep_sched)}). Connection buffer is {buffer} min."
            )
        else:
            reason = (
                f"Only {available_transfer} min is available before departure, while ~{est_transfer} min is estimated "
                f"for transfer (buffer: {buffer} min)."
            )
        action = "Check alternative connecting trains immediately."
    elif buffer < DEFAULT_THRESHOLDS["moderate_min"]:
        level = "HIGH"
        risk_pct = max(58, 78 - buffer * 2)
        reason = (
            f"Only {available_transfer} min available between trains; after ~{est_transfer} min transfer time, "
            f"only {buffer} min buffer remains."
        )
        action = "Prepare to deboard early and move straight to the connecting platform."
    elif buffer <= DEFAULT_THRESHOLDS["low_above"]:
        level = "MODERATE"
        risk_pct = max(30, 56 - (buffer - 10) * 2)
        reason = (
            f"{available_transfer} min available with a {buffer} min buffer after ~{est_transfer} min walking time. "
            f"Any extra delay could put your connection at risk."
        )
        action = "Keep monitoring updates and stay aware of platform changes."
    else:
        level = "LOW"
        risk_pct = max(8, 25 - (buffer - 20) // 2)
        reason = (
            f"{available_transfer} min available provides a comfortable {buffer} min buffer beyond ~{est_transfer} min transfer time."
        )
        action = "No urgent action needed. Continue monitoring departure reminders."

    return {
        "risk_level": level,
        "risk_percentage": risk_pct,
        "predicted_source_arrival": format_time_12h(predicted_src_arr),
        "predicted_source_arrival_min": predicted_src_arr,
        "connecting_departure": format_time_12h(dst_dep_sched),
        "available_transfer_minutes": available_transfer,
        "estimated_transfer_minutes": est_transfer,
        "connection_buffer_minutes": buffer,
        "reason": reason,
        "recommended_action": action,
        "thresholds": {
            "low_above_minutes": DEFAULT_THRESHOLDS["low_above"],
            "moderate_range": "10–20 minutes",
            "high_range": "0–9 minutes",
            "critical_below_minutes": 0,
            "note": "Configurable connection thresholds — estimates only, not official railway rules.",
        },
    }


def _build_station_progression(row: Dict[str, Any], src: Dict[str, Any], dst: Dict[str, Any]) -> List[Dict[str, Any]]:
    route_progress = float(row.get("route_progress") if row.get("route_progress") is not None else 0.14)
    is_completed = row.get("sim_status") == "completed" or route_progress >= 0.999
    idx_curr = 7 if is_completed else min(6, max(0, int(row.get("progress_station_index", 1))))
    delay_min = max(0, int(row.get("source_delay_min") or 0))
    dep_a = int(src.get("departure_min", parse_time_to_min(src["scheduled_departure"], 540)))
    arr_a = int(src.get("arrival_min", parse_time_to_min(src["scheduled_arrival"], 1050)))
    dep_b = int(dst.get("departure_min", parse_time_to_min(dst["scheduled_departure"], 1065)))
    arr_b = int(dst.get("arrival_min", parse_time_to_min(dst["scheduled_arrival"], 1290)))
    if dep_b < arr_a - 180:
        dep_b += 1440
    if arr_b < dep_b:
        arr_b += 1440

    route = list(DEMO_STATIONS_ROUTE)
    # Dynamically apply custom confirmed origin/interchange/destination names if user changed tickets
    route[0] = {**route[0], "name": src["origin"]}
    route[4] = {**route[4], "name": src["destination"]}
    route[7] = {**route[7], "name": dst["destination"]}

    out: List[Dict[str, Any]] = []
    for i, st in enumerate(route):
        if is_completed and i == 7:
            status = "completed"
        elif i < idx_curr:
            status = "completed"
        elif i == idx_curr:
            status = "current"
        elif i == idx_curr + 1:
            status = "next"
        else:
            status = "upcoming"

        if i <= INTERCHANGE_INDEX:
            ratio = i / float(INTERCHANGE_INDEX)
            sched_arr_m = int(round(dep_a + ratio * max(1, arr_a - dep_a)))
            sched_dep_m = dep_a if i == 0 else (None if i == INTERCHANGE_INDEX else sched_arr_m + 3)
            st_delay = 0 if i == 0 else delay_min
            pred_arr_m = sched_arr_m + st_delay if i > 0 else sched_arr_m
            train_num = src["train_number"]
        else:
            ratio = (i - INTERCHANGE_INDEX) / float(7 - INTERCHANGE_INDEX)
            sched_arr_m = int(round(dep_b + ratio * max(1, arr_b - dep_b)))
            sched_dep_m = None if i == 7 else sched_arr_m + 3
            st_delay = 0
            pred_arr_m = sched_arr_m
            train_num = dst["train_number"]

        out.append({
            **st,
            "index": i,
            "status": status,
            "train_number": train_num,
            "scheduled_arrival": format_time_12h(sched_arr_m) if i > 0 else "—",
            "predicted_arrival": format_time_12h(pred_arr_m) if i > 0 else "—",
            "scheduled_departure": format_time_12h(sched_dep_m) if sched_dep_m is not None else (format_time_12h(dep_b) if i == INTERCHANGE_INDEX else "—"),
            "delay_minutes": st_delay,
            "route_progress_percent": round((i / 7.0) * 100.0),
        })
    return out


def _build_recovery_options(src: Dict[str, Any], dst: Dict[str, Any], risk: Dict[str, Any]) -> List[Dict[str, Any]]:
    if risk["risk_level"] not in ("HIGH", "CRITICAL"):
        return []

    pred_min = int(risk["predicted_source_arrival_min"])
    interchange = src["destination"]
    final_dest = dst["destination"]
    return [
        {
            "id": "rec-1",
            "title": f"Alternative Option 1 — {interchange} to {final_dest}",
            "departure": format_time_12h(max(pred_min + 45, 18 * 60 + 45)),
            "arrival": format_time_12h(max(pred_min + 45, 18 * 60 + 45) + 230),
            "type": "Alternative Connecting Train",
            "reason": f"Leaves after your revised arrival ({risk['predicted_source_arrival']}) with a safer transfer window.",
            "is_simulated": True,
            "disclaimer": "Simulated recovery estimate — no replacement ticket is booked or guaranteed.",
        },
        {
            "id": "rec-2",
            "title": f"Alternative Option 2 — {interchange} to {final_dest}",
            "departure": format_time_12h(max(pred_min + 105, 19 * 60 + 45)),
            "arrival": format_time_12h(max(pred_min + 105, 19 * 60 + 45) + 240),
            "type": "Later Backup Option",
            "reason": "Provides extra buffer in case of further delay on the source train.",
            "is_simulated": True,
            "disclaimer": "Simulated recovery estimate — verify schedules on official railway channels.",
        },
        {
            "id": "rec-support",
            "title": "Contact Railway Support / Station Helpdesk",
            "departure": "Immediate",
            "arrival": "—",
            "type": "Support Guidance",
            "reason": "Ask station staff about connecting train boarding or onward travel rules. Refunds are not guaranteed.",
            "is_simulated": True,
            "disclaimer": "General passenger guidance only.",
        },
    ]


def _compute_sim_clock_min(progress: float, src: Dict[str, Any], dst: Dict[str, Any], delay_min: int) -> float:
    """Map route progress (0..1) onto the scheduled/delayed journey clock (independent of wall time)."""
    dep_a = int(src.get("departure_min", parse_time_to_min(src["scheduled_departure"], 540)))
    arr_a = int(src.get("arrival_min", parse_time_to_min(src["scheduled_arrival"], 1050))) + max(0, delay_min)
    dep_b = int(dst.get("departure_min", parse_time_to_min(dst["scheduled_departure"], 1065)))
    arr_b = int(dst.get("arrival_min", parse_time_to_min(dst["scheduled_arrival"], 1290)))
    if dep_b < int(src.get("arrival_min", 1050)) - 180:
        dep_b += 1440
    if arr_b < dep_b:
        arr_b += 1440

    if progress <= INTERCHANGE_PROGRESS:
        ratio = max(0.0, min(1.0, progress / max(0.001, INTERCHANGE_PROGRESS)))
        return dep_a + ratio * max(1, arr_a - dep_a)
    ratio = max(0.0, min(1.0, (progress - INTERCHANGE_PROGRESS) / max(0.001, 1.0 - INTERCHANGE_PROGRESS)))
    return dep_b + ratio * max(1, arr_b - dep_b)


def _advance_simulation_if_running() -> Dict[str, Any]:
    """Deterministically advance persisted train progression based on elapsed real time × speed."""
    row = _fetch_scenario_row()
    if row["mode"] != "DEMO" or not bool(row["journey_active"]):
        return row
    if row.get("sim_status") != "running":
        return row

    now_dt = _now_dt()
    now_iso = now_dt.isoformat()
    last_dt = _parse_iso(row.get("last_sim_tick_at")) or now_dt
    elapsed_sec = max(0.0, min(MAX_SIM_DT_SEC, (now_dt - last_dt).total_seconds()))
    if elapsed_sec < 0.05:
        return row

    src = json.loads(row["source_json"])
    dst = json.loads(row["connecting_json"])
    speed = float(row.get("sim_speed") or 1.0)
    delay = max(0, int(row.get("source_delay_min") or 0))
    cancelled = bool(row.get("connecting_cancelled"))
    old_progress = float(row.get("route_progress") or 0.0)
    old_idx = int(row.get("progress_station_index") or 0)

    # Slower physical pacing when the source train is delayed
    delay_factor = 1.0 / (1.0 + delay / 120.0) if old_progress < INTERCHANGE_PROGRESS else 1.0
    delta = elapsed_sec * BASE_SIM_RATE_PER_SEC * speed * delay_factor
    new_progress = min(1.0, old_progress + delta)
    new_status = "running"

    route = list(DEMO_STATIONS_ROUTE)
    route[0] = {**route[0], "name": src["origin"]}
    route[INTERCHANGE_INDEX] = {**route[INTERCHANGE_INDEX], "name": src["destination"]}
    route[7] = {**route[7], "name": dst["destination"]}

    # Hold at interchange if connecting train is cancelled
    if cancelled and new_progress >= INTERCHANGE_PROGRESS:
        new_progress = INTERCHANGE_PROGRESS
        new_status = "paused"
        movement = f"Held at {src['destination']} — Connecting train cancelled"
    elif new_progress >= 0.999:
        new_progress = 1.0
        new_status = "completed"
        movement = f"Arrived at {dst['destination']}"
    else:
        idx_now = min(6, int(new_progress * 7))
        next_name = route[min(7, idx_now + 1)]["name"]
        movement = f"En Route to {next_name}" if delay == 0 else f"En Route to {next_name} (+{delay} min delayed)"

    new_idx = min(7, int(new_progress * 7 + 0.001))
    new_clock = _compute_sim_clock_min(new_progress, src, dst, delay)

    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE demo_scenarios
            SET route_progress = ?, progress_station_index = ?, sim_clock_min = ?,
                sim_status = ?, movement_status = ?, last_sim_tick_at = ?, updated_at = ?
            WHERE id = 1
            """,
            (round(new_progress, 5), new_idx, round(new_clock, 2), new_status, movement, now_iso, now_iso),
        )
        conn.commit()
    finally:
        conn.close()

    # Log deduplicated station progression events & automatic passenger notifications
    journey_started_flag = int(row.get("journey_started_notified") or 0)
    if new_progress > 0.015 and journey_started_flag == 0:
        conn = get_connection()
        try:
            conn.execute("UPDATE demo_scenarios SET journey_started_notified = 1 WHERE id = 1")
            conn.commit()
        finally:
            conn.close()
        _log_event(f"journey-started-{src['train_number']}", src["train_number"], "journey_started", f"Train {src['train_number']} departed from {src['origin']}.")
        _add_demo_notification(
            f"auto-start-{src['train_number']}",
            "info",
            "Journey Started",
            f"ASTRAIL: Your journey has started! Train {src['train_number']} has departed from {src['origin']}. Track your journey and connecting train updates through ASTRAIL.",
            "journey_started",
            category="movement",
        )

    # Flush persistent scheduled reminders matching simulated clock
    _flush_due_scheduled_notifications(new_clock, connecting_cancelled=cancelled)

    if new_idx > old_idx:
        st_name = route[new_idx]["name"]
        next_name = route[min(7, new_idx + 1)]["name"] if new_idx < 7 else ""
        trn = src["train_number"] if new_idx <= INTERCHANGE_INDEX else dst["train_number"]
        summary = (
            f"{trn} arrived at interchange {st_name}."
            if new_idx == INTERCHANGE_INDEX
            else f"{trn} reached {st_name} (simulated progression)."
        )
        _log_event(f"station-arr-{new_idx}-{trn}", trn, "station_arrival", summary, "", {"station": st_name, "progress": round(new_progress, 4)})

        if new_idx == INTERCHANGE_INDEX:
            _add_demo_notification(
                f"auto-interchange-{src['train_number']}",
                "info",
                f"Arrived at Interchange: {st_name}",
                f"ASTRAIL: Your source train {src['train_number']} has arrived at {st_name}. Your connecting train {dst['train_number']} is scheduled to depart at {dst['scheduled_departure']}.",
                "interchange_arrival",
                category="arrival",
            )
        elif new_idx in (2, 5):
            # Notify only meaningful configured station milestones (avoid excessive alerts)
            _add_demo_notification(
                f"auto-station-{new_idx}-{trn}",
                "info",
                f"Reached {st_name}",
                f"ASTRAIL: Your train {trn} has reached {st_name}. Your journey is progressing as scheduled. Next stop: {next_name}.",
                "station_milestone",
                category="movement",
            )

    if new_status == "completed" and old_progress < 0.999:
        _log_event(f"journey-complete-{dst['train_number']}", dst["train_number"], "journey_completed", f"Journey completed at {dst['destination']}.")
        _add_demo_notification(
            f"auto-complete-{dst['train_number']}",
            "info",
            "Journey Completed",
            "ASTRAIL: Your journey has been completed successfully. Thank you for travelling with ASTRAIL. Have a safe onward journey.",
            "journey_completed",
            category="completion",
        )

    return _fetch_scenario_row()


def control_simulation(action: str, *, speed: Optional[float] = None) -> Tuple[Dict[str, Any], str]:
    """Start, pause, resume, restart, speed-adjust, or advance the backend simulation engine."""
    row = _fetch_scenario_row()
    src = json.loads(row["source_json"])
    dst = json.loads(row["connecting_json"])
    now = _now_iso()

    conn = get_connection()
    try:
        if action in ("start", "resume"):
            cur_prog = float(row.get("route_progress") or 0.0)
            if cur_prog >= 0.999:
                cur_prog = 0.0
            conn.execute(
                "UPDATE demo_scenarios SET sim_status = 'running', route_progress = ?, last_sim_tick_at = ?, updated_at = ? WHERE id = 1",
                (cur_prog, now, now),
            )
            msg = "Journey simulation running."
        elif action == "pause":
            _advance_simulation_if_running()
            conn.execute(
                "UPDATE demo_scenarios SET sim_status = 'paused', movement_status = 'Paused', last_sim_tick_at = ?, updated_at = ? WHERE id = 1",
                (now, now),
            )
            msg = "Journey simulation paused."
        elif action == "restart":
            dep_a = int(src.get("departure_min", 540))
            conn.execute(
                """
                UPDATE demo_scenarios
                SET sim_status = 'running', route_progress = 0.02, progress_station_index = 0,
                    sim_clock_min = ?, movement_status = ?, journey_started_notified = 0,
                    last_sim_tick_at = ?, updated_at = ?
                WHERE id = 1
                """,
                (float(dep_a), f"Departed {src['origin']}", now, now),
            )
            conn.execute("DELETE FROM journey_events WHERE event_type IN ('station_arrival', 'journey_started', 'journey_completed')")
            conn.commit()
            _schedule_journey_reminders(src, dst)
            msg = f"Journey simulation restarted from {src['origin']}."
            return build_demo_state(), msg
        elif action == "speed":
            sp = float(speed or 1.0)
            if sp not in (1.0, 2.0, 5.0):
                raise ValueError("Simulation speed must be 1, 2, or 5.")
            conn.execute(
                "UPDATE demo_scenarios SET sim_speed = ?, last_sim_tick_at = ?, updated_at = ? WHERE id = 1",
                (sp, now, now),
            )
            msg = f"Simulation speed set to {int(sp)}x."
        elif action == "advance":
            cur_idx = int(row.get("progress_station_index") or 0)
            next_idx = min(7, cur_idx + 1)
            next_prog = round(next_idx / 7.0, 5)
            delay = max(0, int(row.get("source_delay_min") or 0))
            next_clock = _compute_sim_clock_min(next_prog, src, dst, delay)
            status = "completed" if next_idx == 7 else str(row.get("sim_status") or "running")
            conn.execute(
                """
                UPDATE demo_scenarios
                SET route_progress = ?, progress_station_index = ?, sim_clock_min = ?,
                    sim_status = ?, last_sim_tick_at = ?, updated_at = ?
                WHERE id = 1
                """,
                (next_prog, next_idx, round(next_clock, 2), status, now, now),
            )
            conn.commit()
            _flush_due_scheduled_notifications(next_clock, connecting_cancelled=bool(row.get("connecting_cancelled")))
            if next_idx == INTERCHANGE_INDEX:
                _add_demo_notification(
                    f"auto-interchange-{src['train_number']}",
                    "info",
                    f"Arrived at Interchange: {src['destination']}",
                    f"ASTRAIL: Your source train {src['train_number']} has arrived at {src['destination']}. Your connecting train {dst['train_number']} departs at {dst['scheduled_departure']}.",
                    "interchange_arrival",
                    category="arrival",
                )
            elif next_idx == 7:
                _add_demo_notification(
                    f"auto-complete-{dst['train_number']}",
                    "info",
                    "Journey Completed",
                    "ASTRAIL: Your journey has been completed successfully. Thank you for travelling with ASTRAIL. Have a safe onward journey.",
                    "journey_completed",
                    category="completion",
                )
            msg = f"Advanced train to station {next_idx + 1} of 8."
            return build_demo_state(), msg
        else:
            raise ValueError(f"Unsupported simulation action: {action}")
        conn.commit()
    finally:
        conn.close()
    return build_demo_state(), msg


def build_demo_state() -> Dict[str, Any]:
    row = _advance_simulation_if_running()
    src = json.loads(row["source_json"])
    dst = json.loads(row["connecting_json"])
    risk = calculate_demo_risk(row, src, dst)
    progression = _build_station_progression(row, src, dst)
    recovery = _build_recovery_options(src, dst, risk)

    route_progress = float(row.get("route_progress") if row.get("route_progress") is not None else (int(row.get("progress_station_index") or 0) / 7.0))
    idx_curr = max(0, min(7, int(row.get("progress_station_index") or 0)))
    prev_station = progression[max(0, idx_curr - 1)]["name"] if idx_curr > 0 else progression[0]["name"]
    curr_station = progression[idx_curr]["name"]
    next_station = progression[min(7, idx_curr + 1)]["name"] if idx_curr < 7 else "Journey Complete"
    active_trn = src["train_number"] if idx_curr <= INTERCHANGE_INDEX else dst["train_number"]
    sim_clock_min = float(row.get("sim_clock_min") or _compute_sim_clock_min(route_progress, src, dst, int(row.get("source_delay_min") or 0)))

    conn = get_connection()
    try:
        ev_rows = conn.execute(
            "SELECT id, train_number, event_type, summary, raw_message, created_at FROM journey_events ORDER BY id DESC LIMIT 30"
        ).fetchall()
        notif_rows = conn.execute(
            """
            SELECT id, severity, title, message, event_type, category, is_read,
                   channel, delivery_status, sms_provider, sms_delivery_note, created_at
            FROM demo_notifications ORDER BY id DESC LIMIT 40
            """
        ).fetchall()
        sched_rows = conn.execute(
            """
            SELECT id, event_type, category, title, trigger_sim_min, status, triggered_at
            FROM scheduled_notifications ORDER BY trigger_sim_min ASC
            """
        ).fetchall()
    finally:
        conn.close()

    platform_changed = bool(row.get("connecting_platform_previous"))
    src_plat = row.get("source_platform") or "Platform Not Confirmed"
    conn_plat = row.get("connecting_platform") or "Platform Not Confirmed"
    sms_status = get_sms_provider_status()

    return {
        "mode": row["mode"],
        "data_badge": "Data Source: Simulated" if row["mode"] == "DEMO" else "Live Provider Pending",
        "sms_provider_status": sms_status,
        "scheduled_notifications": [
            {
                **dict(r),
                "trigger_time_label": format_time_12h(int(round(r["trigger_sim_min"]))),
            }
            for r in sched_rows
        ],
        "live_available": False,
        "live_error": (
            "No authorized live railway API provider is configured. Set FOG_MODE_RAILWAY_PROVIDER and API keys on the backend to enable Live Feed. Simulated data is never substituted."
            if row["mode"] == "LIVE"
            else None
        ),
        "journey_active": bool(row["journey_active"]),
        "journey_title": row["journey_title"],
        "simulation": {
            "status": row.get("sim_status") or "running",
            "speed": float(row.get("sim_speed") or 1.0),
            "route_progress": round(route_progress, 5),
            "progress_percent": round(route_progress * 100.0, 1),
            "current_station": curr_station,
            "previous_station": prev_station,
            "next_station": next_station,
            "active_train_number": active_trn,
            "simulated_clock": format_time_12h(int(round(sim_clock_min))),
            "movement_status": row.get("movement_status") or f"En Route to {next_station}",
            "last_updated": row.get("last_sim_tick_at") or row["updated_at"],
            "base_rate_per_sec": BASE_SIM_RATE_PER_SEC,
        },
        "source_train": {
            **src,
            "delay_minutes": int(row["source_delay_min"]),
            "predicted_arrival": risk["predicted_source_arrival"],
            "platform": src_plat,
            "platform_simulated": bool(row.get("source_platform")),
        },
        "connecting_train": {
            **dst,
            "is_cancelled": bool(row["connecting_cancelled"]),
            "approaching_departure_min": row.get("connecting_approaching_min"),
            "platform": conn_plat,
            "previous_platform": row.get("connecting_platform_previous"),
            "platform_changed": platform_changed,
            "platform_simulated": bool(row.get("connecting_platform")),
        },
        "platform_transfer": {
            "source_platform": src_plat,
            "connecting_platform": conn_plat,
            "previous_connecting_platform": row.get("connecting_platform_previous"),
            "platform_changed": platform_changed,
            "estimated_walking_minutes": int(row["estimated_transfer_min"]),
            "transfer_buffer_minutes": risk["connection_buffer_minutes"],
            "recommendation": (
                f"Platform changed from {row['connecting_platform_previous']} to {conn_plat}. Allow ~{row['estimated_transfer_min']} min walking time."
                if platform_changed
                else f"Proceed from {src_plat} to {conn_plat} upon arrival (est. ~{row['estimated_transfer_min']} min walk, simulated)."
            ),
            "is_simulated": True,
        },
        "risk": risk,
        "station_progression": progression,
        "recovery_options": recovery,
        "events": [dict(r) for r in ev_rows],
        "notifications": [{**dict(r), "is_read": bool(r["is_read"])} for r in notif_rows],
        "sample_sms_messages": SAMPLE_SMS_MESSAGES,
        "updated_at": row["updated_at"],
    }


def _persist_risk_assessment(risk: Dict[str, Any]) -> None:
    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO risk_assessments (risk_level, available_transfer_min, estimated_transfer_min, connection_buffer_min, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                risk["risk_level"],
                risk["available_transfer_minutes"],
                risk["estimated_transfer_minutes"],
                risk["connection_buffer_minutes"],
                risk["reason"],
                _now_iso(),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def apply_demo_event(
    event_type: str,
    *,
    delay_minutes: Optional[int] = None,
    new_platform: Optional[str] = None,
    previous_platform: Optional[str] = None,
    approaching_min: Optional[int] = None,
    raw_message: str = "",
) -> Tuple[Dict[str, Any], str]:
    """Mutate persisted demo scenario state, recalculate risk, log event & create notification."""
    row = _fetch_scenario_row()
    src = json.loads(row["source_json"])
    dst = json.loads(row["connecting_json"])
    now = _now_iso()

    conn = get_connection()
    try:
        if event_type == "delay":
            d = max(0, min(240, int(delay_minutes or 0)))
            cur_prog = float(row.get("route_progress") or 0.14)
            # Keep train on the source leg while delayed before interchange so ETA/risk stay honest
            new_prog = min(cur_prog, INTERCHANGE_PROGRESS - 0.04) if cur_prog >= INTERCHANGE_PROGRESS else max(cur_prog, 0.14)
            new_idx = min(INTERCHANGE_INDEX - 1, int(new_prog * 7 + 0.001))
            new_clock = _compute_sim_clock_min(new_prog, src, dst, d)
            conn.execute(
                """
                UPDATE demo_scenarios
                SET source_delay_min = ?, progress_station_index = ?, route_progress = ?,
                    sim_clock_min = ?, movement_status = ?, last_sim_tick_at = ?, updated_at = ?
                WHERE id = 1
                """,
                (d, new_idx, round(new_prog, 5), round(new_clock, 2), f"Delayed +{d} min — En Route", now, now),
            )
            conn.commit()
            updated_row = _fetch_scenario_row()
            risk = calculate_demo_risk(updated_row, src, dst)
            _persist_risk_assessment(risk)

            summary = f"{src['train_number']} delayed by {d} min → revised arrival {risk['predicted_source_arrival']} ({risk['risk_level']} risk)."
            _log_event(f"delay-{d}-{risk['risk_level']}", src["train_number"], "delay", summary, raw_message, {"delay_minutes": d})

            prev_risk = str(row.get("last_notified_risk_level") or "")
            new_risk = risk["risk_level"]
            conn.execute("UPDATE demo_scenarios SET last_notified_risk_level = ? WHERE id = 1", (new_risk,))
            conn.commit()

            # 1. Delay alert (deduplicated per delay duration)
            _add_demo_notification(
                f"delay-update-{src['train_number']}-{d}",
                "warning" if d >= 20 else "info",
                f"Train Delay Update (+{d} min)",
                f"ASTRAIL ALERT: Your train {src['train_number']} is running {d} minutes late. Revised estimated arrival at {src['destination']}: {risk['predicted_source_arrival']}.",
                "delay_update",
                category="delay",
            )

            # 2. Connection risk escalation alert ONLY on meaningful state transition
            if new_risk != prev_risk and new_risk == "CRITICAL":
                _add_demo_notification(
                    f"risk-transition-{new_risk}-{d}",
                    "critical",
                    "CRITICAL Connection Alert",
                    "ASTRAIL CRITICAL ALERT: Your source train is now expected to arrive after your connecting train departs. Your connection is at risk. Please review the available recovery suggestions.",
                    "critical_missed_connection",
                    category="risk",
                )
            elif new_risk != prev_risk and new_risk == "HIGH":
                _add_demo_notification(
                    f"risk-transition-{new_risk}-{d}",
                    "warning",
                    "Connection Risk High",
                    f"ASTRAIL ALERT: Your connection at {src['destination']} now has only {risk['connection_buffer_minutes']} min buffer. Please prepare to transfer immediately upon arrival.",
                    "delay_risk",
                    category="risk",
                )
            return build_demo_state(), summary

        if event_type == "platform_change":
            prev_p = previous_platform or row.get("connecting_platform") or "Platform 4"
            next_p = new_platform or ("Platform 8" if "8" not in prev_p else "Platform 4")
            new_walk = 15 if next_p != "Platform 4" else 10
            conn.execute(
                """
                UPDATE demo_scenarios
                SET connecting_platform_previous = ?, connecting_platform = ?,
                    estimated_transfer_min = ?, updated_at = ?
                WHERE id = 1
                """,
                (prev_p, next_p, new_walk, now),
            )
            conn.commit()
            updated_row = _fetch_scenario_row()
            risk = calculate_demo_risk(updated_row, src, dst)
            _persist_risk_assessment(risk)

            summary = f"{dst['train_number']} platform changed from {prev_p} to {next_p}. Est. transfer time updated to {new_walk} min."
            _log_event(f"platform-{prev_p}-{next_p}", dst["train_number"], "platform_change", summary, raw_message, {"from": prev_p, "to": next_p})
            _add_demo_notification(
                f"plat-{prev_p}-{next_p}",
                "warning",
                "Platform Change Alert",
                f"Connecting train {dst['train_number']} departure platform changed from {prev_p} to {next_p}. Est. walking time: {new_walk} min. Remaining buffer: {risk['connection_buffer_minutes']} min.",
                "platform_change",
            )
            return build_demo_state(), summary

        if event_type == "approaching_departure":
            mins = int(approaching_min if approaching_min is not None else 5)
            conn.execute(
                "UPDATE demo_scenarios SET connecting_approaching_min = ?, progress_station_index = 4, route_progress = ?, movement_status = ?, last_sim_tick_at = ?, updated_at = ? WHERE id = 1",
                (mins, round(INTERCHANGE_PROGRESS, 5), f"At {src['destination']} — Connecting departs in {mins}m", now, now),
            )
            conn.commit()
            summary = f"{dst['train_number']} scheduled to depart in {mins} minutes."
            _log_event(f"approach-{mins}", dst["train_number"], "approaching_departure", summary, raw_message, {"minutes": mins})
            _add_demo_notification(
                f"approach-{mins}",
                "warning",
                "Train Departs Soon",
                f"Your connecting train {dst['train_number']} departs in {mins} minutes. Please reach the boarding platform immediately.",
                "approaching_departure",
            )
            return build_demo_state(), summary

        if event_type == "cancellation":
            conn.execute(
                "UPDATE demo_scenarios SET connecting_cancelled = 1, updated_at = ? WHERE id = 1",
                (now,),
            )
            conn.commit()
            updated_row = _fetch_scenario_row()
            risk = calculate_demo_risk(updated_row, src, dst)
            _persist_risk_assessment(risk)
            summary = f"Connecting train {dst['train_number']} marked cancelled (simulated update)."
            _log_event("cancel-connecting", dst["train_number"], "cancellation", summary, raw_message)
            _add_demo_notification(
                "cancel-connecting",
                "critical",
                "CRITICAL: Service Cancelled",
                f"Your connecting train {dst['train_number']} has been marked cancelled in the simulated schedule. Please review Recovery Assistance options.",
                "cancellation",
            )
            return build_demo_state(), summary

        if event_type == "reminder_1h":
            summary = f"1-hour departure reminder triggered for {src['train_number']}."
            _log_event("rem-1h", src["train_number"], "reminder_1h", summary)
            _add_demo_notification(
                "rem-1h",
                "info",
                "Departure in 1 Hour",
                "Your train departs in 1 hour. Please prepare for your journey.",
                "departure_1h",
            )
            return build_demo_state(), summary

        if event_type == "reminder_5m":
            summary = f"5-minute departure reminder triggered for {src['train_number']}."
            _log_event("rem-5m", src["train_number"], "reminder_5m", summary)
            _add_demo_notification(
                "rem-5m",
                "warning",
                "Departure in 5 Minutes",
                "Your train departs in 5 minutes. Please reach the boarding platform on time.",
                "departure_5m",
            )
            return build_demo_state(), summary

        raise ValueError(f"Unsupported demo event: {event_type}")
    finally:
        conn.close()


def parse_railway_message(
    raw_text: str,
    src_train_num: str,
    dst_train_num: str,
    channel: str = "SMS",
) -> Dict[str, Any]:
    """Deterministically parse a passenger-supplied SMS or Email railway update.

    Returns structured details without mutating state. Clearly marks origin as unverified.
    """
    text = (raw_text or "").strip()
    ch = (channel or "SMS").upper()
    if ch not in ("SMS", "EMAIL"):
        ch = "SMS"

    if len(text) < 10:
        return {
            "valid": False,
            "channel": ch,
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
            "error": "Message is too short. Paste a railway update referencing one of your trains.",
        }

    known_src = (src_train_num or "").strip().upper()
    known_dst = (dst_train_num or "").strip().upper()
    upper = text.upper()

    match_src = bool(known_src and known_src in upper)
    match_dst = bool(known_dst and known_dst in upper)

    if not match_src and not match_dst:
        return {
            "valid": False,
            "channel": ch,
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
            "error": f"Unknown train in {ch}. Please reference your active trains ({known_src} or {known_dst}).",
        }

    if match_src and match_dst:
        return {
            "valid": False,
            "channel": ch,
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
            "error": "Ambiguous message referencing both trains. Please split into separate updates per train.",
        }

    role = "source" if match_src else "connecting"
    train_number = known_src if match_src else known_dst

    # 1. Cancellation check
    if re.search(r"\b(cancel|cancelled|canceled)\b", text, re.I):
        return {
            "valid": True,
            "channel": ch,
            "role": role,
            "train_number": train_number,
            "event_type": "cancellation",
            "summary": f"{train_number} marked cancelled ({ch}, unverified).",
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
        }

    # 2. Platform change check (supports "from Platform X to Platform Y" AND "changed to Platform Y")
    plat_from_to = re.search(
        r"platform\s*(?:has\s*)?(?:changed\s*)?(?:from\s*)?(?:platform\s*)?(\d+)\s*(?:to|->|→)\s*(?:platform\s*)?(\d+)",
        text,
        re.I,
    )
    plat_to_only = re.search(
        r"platform\s*(?:has\s*)?(?:been\s*)?(?:changed|shifted|moved|updated)\s*(?:to|at)\s*(?:platform\s*)?(\d+)",
        text,
        re.I,
    ) or re.search(r"depart(?:s|ing)?\s+(?:from|at)\s+platform\s*(\d+)", text, re.I)

    if plat_from_to:
        prev_p = f"Platform {plat_from_to.group(1)}"
        new_p = f"Platform {plat_from_to.group(2)}"
        return {
            "valid": True,
            "channel": ch,
            "role": role,
            "train_number": train_number,
            "event_type": "platform_change",
            "previous_platform": prev_p,
            "new_platform": new_p,
            "summary": f"{train_number} platform changed from {prev_p} to {new_p}.",
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
        }
    if plat_to_only:
        new_p = f"Platform {plat_to_only.group(1)}"
        return {
            "valid": True,
            "channel": ch,
            "role": role,
            "train_number": train_number,
            "event_type": "platform_change",
            "previous_platform": None,
            "new_platform": new_p,
            "summary": f"{train_number} departure platform changed to {new_p}.",
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
        }

    # 3. Approaching departure check
    app_match = re.search(r"depart(?:s|ing)?\s+in\s+(\d+)\s*(?:min|minutes?)", text, re.I)
    if app_match:
        mins = int(app_match.group(1))
        return {
            "valid": True,
            "channel": ch,
            "role": role,
            "train_number": train_number,
            "event_type": "approaching_departure",
            "approaching_min": mins,
            "summary": f"{train_number} departing in {mins} min.",
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
        }

    # 4. Delay check
    delay_match = re.search(r"(\d+)\s*(?:min|mins|minutes?)\s*(?:late|delay|delayed)", text, re.I)
    if not delay_match:
        delay_match = re.search(r"(?:delay|delayed|late)\s*(?:by\s*)?(\d+)\s*(?:min|mins|minutes?)", text, re.I)
    eta_match = re.search(r"(?:expected|revised|new)\s*arrival[^0-9]*([01]?\d:[0-5]\d\s*(?:AM|PM))", text, re.I)
    if delay_match:
        d_mins = int(delay_match.group(1))
        revised_eta = eta_match.group(1).upper() if eta_match else None
        return {
            "valid": True,
            "channel": ch,
            "role": role,
            "train_number": train_number,
            "event_type": "delay",
            "delay_minutes": d_mins,
            "revised_eta": revised_eta,
            "summary": f"{train_number} delayed by {d_mins} min" + (f" (revised ETA {revised_eta})." if revised_eta else "."),
            "raw_message": text,
            "data_origin": "passenger_supplied_unverified",
        }

    return {
        "valid": False,
        "channel": ch,
        "raw_message": text,
        "data_origin": "passenger_supplied_unverified",
        "error": "Could not identify a supported update (delay, platform change, approaching departure, or cancellation).",
    }


def process_sms_message(raw_text: str, channel: str = "SMS") -> Tuple[Dict[str, Any], str]:
    """Deterministically parse a passenger-supplied SMS/Email update and apply the event."""
    row = _fetch_scenario_row()
    src = json.loads(row["source_json"])
    dst = json.loads(row["connecting_json"])
    parsed = parse_railway_message(raw_text, src["train_number"], dst["train_number"], channel=channel)
    if not parsed["valid"]:
        raise ValueError(parsed["error"])

    ev = parsed["event_type"]
    labeled_raw = f"[{parsed['channel']} · Manual] {parsed['raw_message']}"
    if ev == "cancellation":
        return apply_demo_event("cancellation", raw_message=labeled_raw)
    if ev == "platform_change":
        return apply_demo_event(
            "platform_change",
            previous_platform=parsed.get("previous_platform"),
            new_platform=parsed.get("new_platform"),
            raw_message=labeled_raw,
        )
    if ev == "approaching_departure":
        return apply_demo_event(
            "approaching_departure",
            approaching_min=parsed.get("approaching_min"),
            raw_message=labeled_raw,
        )
    if ev == "delay":
        return apply_demo_event(
            "delay",
            delay_minutes=parsed.get("delay_minutes"),
            raw_message=labeled_raw,
        )
    raise ValueError("Unsupported railway message update.")


def save_confirmed_two_ticket_journey(
    src_ticket: Dict[str, Any],
    dst_ticket: Dict[str, Any],
    messages: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """Validate station continuity & persist both tickets separately + one combined demo journey."""
    dest_a = str(src_ticket.get("destination", "")).strip()
    orig_b = str(dst_ticket.get("origin", "")).strip()
    if not dest_a or not orig_b:
        raise ValueError("Both interchange stations are required.")
    if dest_a.lower() != orig_b.lower():
        raise ValueError(
            f"Station mismatch: Source train arrives at {dest_a}, while connecting train departs from {orig_b}."
        )

    dep_a = parse_time_to_min(src_ticket["scheduled_departure"], 540)
    arr_a = parse_time_to_min(src_ticket["scheduled_arrival"], 1050)
    dep_b = parse_time_to_min(dst_ticket["scheduled_departure"], 1065)
    arr_b = parse_time_to_min(dst_ticket["scheduled_arrival"], 1290)

    src_clean = {
        **src_ticket,
        "departure_min": dep_a,
        "arrival_min": arr_a,
        "scheduled_departure": format_time_12h(dep_a),
        "scheduled_arrival": format_time_12h(arr_a),
        "platform": src_ticket.get("platform") or None,
    }
    dst_clean = {
        **dst_ticket,
        "departure_min": dep_b,
        "arrival_min": arr_b,
        "scheduled_departure": format_time_12h(dep_b),
        "scheduled_arrival": format_time_12h(arr_b),
        "platform": dst_ticket.get("platform") or None,
    }

    now = _now_iso()
    conn = get_connection()
    try:
        conn.execute("DELETE FROM ticket_uploads WHERE source_mode = 'DEMO'")
        for role, item in (("source", src_clean), ("connecting", dst_clean)):
            conn.execute(
                """
                INSERT INTO ticket_uploads (
                    role, reference_code, train_number, train_name, origin, destination,
                    journey_date, scheduled_departure, scheduled_arrival, source_mode, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DEMO', ?)
                """,
                (
                    role,
                    str(item.get("reference") or "DEMO"),
                    str(item["train_number"]),
                    str(item.get("train_name") or item["train_number"]),
                    str(item["origin"]),
                    str(item["destination"]),
                    str(item.get("journey_date") or ""),
                    item["scheduled_departure"],
                    item["scheduled_arrival"],
                    now,
                ),
            )

        title = f"{src_clean['origin']} → {src_clean['destination']} → {dst_clean['destination']}"
        conn.execute("DELETE FROM journey_events")
        conn.execute("DELETE FROM demo_notifications")
        conn.execute(
            """
            UPDATE demo_scenarios
            SET mode = 'DEMO', journey_active = 1, journey_title = ?,
                source_json = ?, connecting_json = ?,
                source_delay_min = 0, source_platform = ?, connecting_platform = ?,
                connecting_platform_previous = NULL, connecting_cancelled = 0,
                connecting_approaching_min = NULL, estimated_transfer_min = 10,
                progress_station_index = 1, route_progress = 0.14, sim_status = 'running',
                sim_speed = 1.0, sim_clock_min = ?, movement_status = ?,
                last_notified_risk_level = 'INITIAL', journey_started_notified = 0,
                last_sim_tick_at = ?, updated_at = ?
            WHERE id = 1
            """,
            (
                title,
                json.dumps(src_clean),
                json.dumps(dst_clean),
                src_clean.get("platform") or "Platform 2",
                dst_clean.get("platform") or "Platform 4",
                float(_compute_sim_clock_min(0.14, src_clean, dst_clean, 0)),
                "En Route",
                now,
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()

    _schedule_journey_reminders(src_clean, dst_clean)
    _log_event("journey-confirmed", src_clean["train_number"], "journey_created", f"Confirmed two-ticket journey: {title}.")
    _add_demo_notification(
        f"auto-confirm-{src_clean['train_number']}-{dst_clean['train_number']}",
        "info",
        "Journey Confirmed",
        f"ASTRAIL: Your journey from {src_clean['origin']} to {dst_clean['destination']} has been confirmed. Your source train ({src_clean['train_number']}) is scheduled to depart at {src_clean['scheduled_departure']}. We will keep you updated throughout your journey.",
        "journey_confirmed",
        category="confirmation",
    )

    # Apply any valid optional passenger-supplied SMS / Email updates supplied at upload time
    if messages:
        for item in messages[:10]:
            txt = str(item.get("text") or "").strip()
            ch = str(item.get("channel") or "SMS").upper()
            if not txt:
                continue
            parsed = parse_railway_message(txt, src_clean["train_number"], dst_clean["train_number"], channel=ch)
            if not parsed["valid"]:
                continue
            labeled = f"[{parsed['channel']} · Manual] {parsed['raw_message']}"
            if parsed["event_type"] == "cancellation":
                apply_demo_event("cancellation", raw_message=labeled)
            elif parsed["event_type"] == "platform_change":
                apply_demo_event(
                    "platform_change",
                    previous_platform=parsed.get("previous_platform"),
                    new_platform=parsed.get("new_platform"),
                    raw_message=labeled,
                )
            elif parsed["event_type"] == "approaching_departure":
                apply_demo_event(
                    "approaching_departure",
                    approaching_min=parsed.get("approaching_min"),
                    raw_message=labeled,
                )
            elif parsed["event_type"] == "delay":
                apply_demo_event("delay", delay_minutes=parsed.get("delay_minutes"), raw_message=labeled)

    return build_demo_state()


def reset_demo_scenario() -> Dict[str, Any]:
    meta = get_sample_tickets_metadata()
    return save_confirmed_two_ticket_journey(meta[0], meta[1])


def set_demo_mode(mode: str) -> Dict[str, Any]:
    m = mode.upper()
    if m not in ("DEMO", "LIVE"):
        raise ValueError("Mode must be DEMO or LIVE.")
    conn = get_connection()
    try:
        conn.execute("UPDATE demo_scenarios SET mode = ?, updated_at = ? WHERE id = 1", (m, _now_iso()))
        conn.commit()
    finally:
        conn.close()
    return build_demo_state()
