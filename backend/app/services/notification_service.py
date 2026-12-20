"""Smart notification service: SMS primary, in-app, optional WhatsApp with consent.

Never claims real SMS/WhatsApp delivery unless confirmed by an external provider.
When credentials are absent, dispatches are recorded honestly as `dev_simulated`.
"""

from typing import Any, Dict, List, Optional
import httpx

from app.config import settings
from app.database import get_connection, now_iso

# Localized alert templates (en, ta, hi, te)
TEMPLATES: Dict[str, Dict[str, Dict[str, str]]] = {
    "otp": {
        "en": {"title": "Verification Code", "msg": "Your ASTRAIL verification code is {otp}. Valid for 5 minutes. Do not share this code."},
        "ta": {"title": "சரிபார்ப்பு குறியீடு", "msg": "உங்கள் ASTRAIL சரிபார்ப்பு குறியீடு {otp}. 5 நிமிடங்களுக்கு செல்லும். யாரிடமும் பகிர வேண்டாம்."},
        "hi": {"title": "सत्यापन कोड", "msg": "आपका ASTRAIL सत्यापन कोड {otp} है। यह 5 मिनट तक मान्य है। इसे किसी से साझा न करें।"},
        "te": {"title": "ధృవీకరణ కోడ్", "msg": "మీ ASTRAIL ధృవీకరణ కోడ్ {otp}. 5 నిమిషాలు చెల్లుబాటు అవుతుంది. ఎవరితోనూ పంచుకోకండి."},
    },
    "delay_update": {
        "en": {"title": "Train Delay Update", "msg": "ASTRAIL: Train {train} is delayed by {delay} min. Est. arrival: {eta}. Remaining transfer buffer: {buffer} min."},
        "ta": {"title": "ரயில் தாமத தகவல்", "msg": "ASTRAIL: ரயில் {train} {delay} நிமிடம் தாமதம். எதிர்பார்க்கும் வருகை: {eta}. மீதமுள்ள இடைவெளி: {buffer} நிமிடம்."},
        "hi": {"title": "ट्रेन देरी अपडेट", "msg": "ASTRAIL: ट्रेन {train} {delay} मिनट लेट है। अनुमानित आगमन: {eta}। शेष ट्रांसफर समय: {buffer} मिनट।"},
        "te": {"title": "రైలు ఆలస్యం సమాచారం", "msg": "ASTRAIL: రైలు {train} {delay} నిమిషాలు ఆలస్యం. అంచనా రాక: {eta}. మిగిలిన బదిలీ సమయం: {buffer} నిమిషాలు."},
    },
    "risk_increased": {
        "en": {"title": "Connection Risk Increased", "msg": "ASTRAIL Alert ({risk}): Your connection at {station} now has {buffer} min buffer. Review backup trains in the app."},
        "ta": {"title": "இணைப்பு ஆபத்து அதிகரிப்பு", "msg": "ASTRAIL எச்சரிக்கை ({risk}): {station} நிலையத்தில் {buffer} நிமிடம் மட்டுமே உள்ளது. மாற்று ரயில்களைப் பாருங்கள்."},
        "hi": {"title": "कनेक्शन जोखिम बढ़ा", "msg": "ASTRAIL चेतावनी ({risk}): {station} पर केवल {buffer} मिनट बचे हैं। ऐप में वैकल्पिक ट्रेन देखें।"},
        "te": {"title": "కనెక్షన్ ప్రమాదం పెరిగింది", "msg": "ASTRAIL హెచ్చరిక ({risk}): {station} వద్ద {buffer} నిమిషాలు మాత్రమే ఉన్నాయి. ప్రత్యామ్నాయ రైళ్లను చూడండి."},
    },
    "critical_warning": {
        "en": {"title": "Critical Connection Warning", "msg": "ASTRAIL CRITICAL: Connection at {station} is at high risk ({buffer} min buffer). Open Recovery Planner now."},
        "ta": {"title": "முக்கிய இணைப்பு எச்சரிக்கை", "msg": "ASTRAIL அவசரம்: {station} இணைப்பு தவறும் அபாயம் ({buffer} நிமிடம்). மாற்று பயணத் திட்டத்தைப் பாருங்கள்."},
        "hi": {"title": "गंभीर कनेक्शन चेतावनी", "msg": "ASTRAIL गंभीर: {station} कनेक्शन छूटने का उच्च जोखिम ({buffer} मिनट)। अभी रिकवरी प्लानर खोलें।"},
        "te": {"title": "కీలక కనెక్షన్ హెచ్చరిక", "msg": "ASTRAIL అత్యవసరం: {station} కనెక్షన్ మిస్ అయ్యే ప్రమాదం ({buffer} నిమిషాలు). రికవరీ ప్లానర్ చూడండి."},
    },
    "cancellation": {
        "en": {"title": "Train Cancellation Alert", "msg": "ASTRAIL: Train {train} is marked cancelled in this scenario. Check alternative routes immediately."},
        "ta": {"title": "ரயில் ரத்து எச்சரிக்கை", "msg": "ASTRAIL: ரயில் {train} ரத்து செய்யப்பட்டதாக குறிக்கப்பட்டுள்ளது. மாற்று வழிகளை உடனே பாருங்கள்."},
        "hi": {"title": "ट्रेन रद्द सूचना", "msg": "ASTRAIL: ट्रेन {train} इस परिदृश्य में रद्द दिखाई गई है। तुरंत वैकल्पिक मार्ग देखें।"},
        "te": {"title": "రైలు రద్దు హెచ్చరిక", "msg": "ASTRAIL: రైలు {train} ఈ దృశ్యంలో రద్దుగా గుర్తించబడింది. వెంటనే ప్రత్యామ్నాయాలను చూడండి."},
    },
    "missed_connection": {
        "en": {"title": "Connection Likely Missed", "msg": "ASTRAIL: Estimated arrival at {station} misses your connecting train ({buffer} min). Alternative demo options are available."},
        "ta": {"title": "இணைப்பு தவறியிருக்கலாம்", "msg": "ASTRAIL: {station} வருகை இணைப்பு ரயிலுக்குப் பின் உள்ளது ({buffer} நிமிடம்). மாற்று ரயில் விருப்பங்களைப் பாருங்கள்."},
        "hi": {"title": "कनेक्शन छूटने की संभावना", "msg": "ASTRAIL: {station} पर आगमन कनेक्टिंग ट्रेन से बाद है ({buffer} मिनट)। वैकल्पिक विकल्प उपलब्ध हैं।"},
        "te": {"title": "కనెక్షన్ మిస్ అయ్యే అవకాశం", "msg": "ASTRAIL: {station} వద్ద రాక కనెక్టింగ్ రైలు తర్వాతే ({buffer} నిమిషాలు). ప్రత్యామ్నాయాలు అందుబాటులో ఉన్నాయి."},
    },
    "recovery_update": {
        "en": {"title": "Recovery Recommendation", "msg": "ASTRAIL: Suggested backup option from {station}: {alt_name} departing at {alt_time}."},
        "ta": {"title": "மாற்று பயண பரிந்துரை", "msg": "ASTRAIL: {station} இருந்து பரிந்துரைக்கப்படும் மாற்று ரயில்: {alt_name}, புறப்பாடு {alt_time}."},
        "hi": {"title": "रिकवरी सुझाव", "msg": "ASTRAIL: {station} से सुझाई गई वैकल्पिक ट्रेन: {alt_name}, प्रस्थान {alt_time}।"},
        "te": {"title": "రికవరీ సూచన", "msg": "ASTRAIL: {station} నుండి సూచించిన ప్రత్యామ్నాయ రైలు: {alt_name}, బయలుదేరే సమయం {alt_time}."},
    },
}


def render_template(event_type: str, language: str, params: Dict[str, Any]) -> Dict[str, str]:
    lang = language if language in ("en", "ta", "hi", "te") else "en"
    tpl_group = TEMPLATES.get(event_type, TEMPLATES["delay_update"])
    tpl = tpl_group.get(lang, tpl_group["en"])
    try:
        return {
            "title": tpl["title"].format(**params),
            "message": tpl["msg"].format(**params),
        }
    except KeyError:
        return {"title": tpl["title"], "message": tpl["msg"]}


def get_provider_status() -> Dict[str, Any]:
    sms_mode = settings.SMS_PROVIDER
    twilio_ready = bool(
        settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER
    )
    msg91_ready = bool(settings.MSG91_AUTH_KEY and settings.MSG91_TEMPLATE_ID)
    whatsapp_ready = bool(twilio_ready and settings.TWILIO_WHATSAPP_FROM)

    if sms_mode == "twilio" and twilio_ready:
        active_sms = "twilio"
        is_live_sms = True
    elif sms_mode == "msg91" and msg91_ready:
        active_sms = "msg91"
        is_live_sms = True
    else:
        active_sms = "dev_simulated"
        is_live_sms = False

    return {
        "sms_provider": active_sms,
        "sms_live": is_live_sms,
        "whatsapp_available": whatsapp_ready,
        "note": (
            "Live SMS provider configured."
            if is_live_sms
            else "Development mode: SMS is simulated locally and NOT sent to a real mobile carrier."
        ),
    }


def _send_via_sms_provider(phone_e164: str, message: str) -> Dict[str, Any]:
    """Dispatch SMS through configured provider or return honest dev_simulated result."""
    status = get_provider_status()
    provider = status["sms_provider"]

    if provider == "twilio":
        try:
            url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
            resp = httpx.post(
                url,
                auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
                data={
                    "From": settings.TWILIO_FROM_NUMBER,
                    "To": phone_e164,
                    "Body": message,
                },
                timeout=8.0,
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return {
                    "delivery_status": "sent",
                    "provider_name": "twilio",
                    "provider_message_id": data.get("sid"),
                    "error_detail": None,
                }
            return {
                "delivery_status": "failed",
                "provider_name": "twilio",
                "provider_message_id": None,
                "error_detail": f"Provider HTTP {resp.status_code}",
            }
        except Exception as exc:
            return {
                "delivery_status": "failed",
                "provider_name": "twilio",
                "provider_message_id": None,
                "error_detail": str(exc)[:180],
            }

    if provider == "msg91":
        try:
            resp = httpx.post(
                "https://control.msg91.com/api/v5/flow/",
                headers={"authkey": settings.MSG91_AUTH_KEY, "content-type": "application/json"},
                json={
                    "template_id": settings.MSG91_TEMPLATE_ID,
                    "recipients": [{"mobiles": phone_e164.lstrip("+"), "message": message}],
                },
                timeout=8.0,
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return {
                    "delivery_status": "sent",
                    "provider_name": "msg91",
                    "provider_message_id": str(data.get("request_id", "")),
                    "error_detail": None,
                }
            return {
                "delivery_status": "failed",
                "provider_name": "msg91",
                "provider_message_id": None,
                "error_detail": f"Provider HTTP {resp.status_code}",
            }
        except Exception as exc:
            return {
                "delivery_status": "failed",
                "provider_name": "msg91",
                "provider_message_id": None,
                "error_detail": str(exc)[:180],
            }

    return {
        "delivery_status": "dev_simulated",
        "provider_name": "dev_mode",
        "provider_message_id": None,
        "error_detail": "No SMS credentials configured; simulated in local log only.",
    }


def _send_via_whatsapp(phone_e164: str, message: str) -> Dict[str, Any]:
    status = get_provider_status()
    if not status["whatsapp_available"]:
        return {
            "delivery_status": "dev_simulated",
            "provider_name": "whatsapp_unconfigured",
            "provider_message_id": None,
            "error_detail": "WhatsApp provider credentials not configured.",
        }
    try:
        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
        resp = httpx.post(
            url,
            auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
            data={
                "From": f"whatsapp:{settings.TWILIO_WHATSAPP_FROM}",
                "To": f"whatsapp:{phone_e164}",
                "Body": message,
            },
            timeout=8.0,
        )
        if resp.status_code in (200, 201):
            return {
                "delivery_status": "sent",
                "provider_name": "twilio_whatsapp",
                "provider_message_id": resp.json().get("sid"),
                "error_detail": None,
            }
        return {
            "delivery_status": "failed",
            "provider_name": "twilio_whatsapp",
            "provider_message_id": None,
            "error_detail": f"Provider HTTP {resp.status_code}",
        }
    except Exception as exc:
        return {
            "delivery_status": "failed",
            "provider_name": "twilio_whatsapp",
            "provider_message_id": None,
            "error_detail": str(exc)[:180],
        }


def dispatch_otp_sms(phone_e164: str, otp: str, language: str = "en") -> Dict[str, Any]:
    content = render_template("otp", language, {"otp": otp})
    return _send_via_sms_provider(phone_e164, content["message"])


def get_notification_preferences(user_id: int) -> Dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM notification_preferences WHERE user_id = ?", (user_id,)
        ).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO notification_preferences (user_id, updated_at) VALUES (?, ?)",
                (user_id, now_iso()),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM notification_preferences WHERE user_id = ?", (user_id,)
            ).fetchone()
        non_bool = {"user_id", "updated_at", "email_address", "sns_subscription_status"}
        return {k: (row[k] if k in non_bool else bool(row[k])) for k in row.keys()}
    finally:
        conn.close()


def update_notification_preferences(user_id: int, updates: Dict[str, Any]) -> Dict[str, Any]:
    allowed_bool = {
        "sms_enabled",
        "in_app_enabled",
        "whatsapp_enabled",
        "whatsapp_consent",
        "email_alerts_enabled",
        "sns_sms_enabled",
        "delay_updates",
        "risk_alerts",
        "critical_warnings",
        "platform_changes",
        "cancellation_alerts",
        "missed_connection_alerts",
        "alternative_suggestions",
        "recovery_updates",
    }
    allowed_str = {"email_address", "sns_subscription_status"}
    fields: Dict[str, Any] = {k: int(bool(v)) for k, v in updates.items() if k in allowed_bool and v is not None}
    for k in allowed_str:
        if k in updates and updates[k] is not None:
            fields[k] = str(updates[k])
    # Require explicit WhatsApp consent
    if fields.get("whatsapp_enabled") == 1 and updates.get("whatsapp_consent") is False:
        fields["whatsapp_enabled"] = 0
    # Keep SNS SMS disabled unless explicitly enabled at backend config level
    if fields.get("sns_sms_enabled") == 1 and not settings.SNS_SMS_ENABLED:
        fields["sns_sms_enabled"] = 0

    if fields:
        get_notification_preferences(user_id)
        sql_parts = [f"{k} = ?" for k in fields] + ["updated_at = ?"]
        values = list(fields.values()) + [now_iso(), user_id]
        conn = get_connection()
        try:
            conn.execute(
                f"UPDATE notification_preferences SET {', '.join(sql_parts)} WHERE user_id = ?",
                tuple(values),
            )
            conn.commit()
        finally:
            conn.close()
    return get_notification_preferences(user_id)


def _category_enabled(prefs: Dict[str, Any], event_type: str) -> bool:
    mapping = {
        "delay_update": "delay_updates",
        "risk_increased": "risk_alerts",
        "critical_warning": "critical_warnings",
        "platform_change": "platform_changes",
        "cancellation": "cancellation_alerts",
        "missed_connection": "missed_connection_alerts",
        "alternative_suggestion": "alternative_suggestions",
        "recovery_update": "recovery_updates",
    }
    pref_key = mapping.get(event_type)
    if not pref_key:
        return True
    return bool(prefs.get(pref_key, True))


def create_journey_notification(
    user: Dict[str, Any],
    journey_id: Optional[int],
    event_type: str,
    severity: str,
    dedupe_key: str,
    params: Dict[str, Any],
    override_title: Optional[str] = None,
    override_message: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Create deduplicated notifications across enabled user channels."""
    user_id = int(user["id"])
    prefs = get_notification_preferences(user_id)
    if not _category_enabled(prefs, event_type):
        return []

    lang = user.get("preferred_language", "en")
    rendered = render_template(event_type, lang, params)
    title = override_title or rendered["title"]
    message = override_message or rendered["message"]
    created: List[Dict[str, Any]] = []

    conn = get_connection()
    try:
        # Deduplicate per user + dedupe_key
        existing = conn.execute(
            "SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?",
            (user_id, dedupe_key),
        ).fetchone()
        if existing is not None:
            return []

        ts = now_iso()

        # 1. Primary channel: SMS (NEVER send SMS to unverified / guest sessions!)
        can_send_external = bool(user.get("is_verified", False)) and not bool(user.get("is_guest", False)) and bool(user.get("phone_e164"))
        if prefs.get("sms_enabled", True) and can_send_external:
            sms_res = _send_via_sms_provider(user["phone_e164"], message)
            cur = conn.execute(
                """
                INSERT INTO notifications (
                    user_id, journey_id, event_type, dedupe_key, severity,
                    channel, language, title, message, delivery_status,
                    provider_name, provider_message_id, error_detail, is_read, created_at
                ) VALUES (?, ?, ?, ?, ?, 'sms', ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    user_id,
                    journey_id,
                    event_type,
                    dedupe_key,
                    severity,
                    lang,
                    title,
                    message,
                    sms_res["delivery_status"],
                    sms_res["provider_name"],
                    sms_res["provider_message_id"],
                    sms_res["error_detail"],
                    ts,
                ),
            )
            created.append(dict(conn.execute("SELECT * FROM notifications WHERE id = ?", (cur.lastrowid,)).fetchone()))

        # 2. In-app channel
        if prefs.get("in_app_enabled", True):
            cur = conn.execute(
                """
                INSERT INTO notifications (
                    user_id, journey_id, event_type, dedupe_key, severity,
                    channel, language, title, message, delivery_status,
                    provider_name, provider_message_id, error_detail, is_read, created_at
                ) VALUES (?, ?, ?, ?, ?, 'in_app', ?, ?, ?, 'in_app_delivered', 'fog_mode_in_app', NULL, NULL, 0, ?)
                """,
                (user_id, journey_id, event_type, dedupe_key, severity, lang, title, message, ts),
            )
            created.append(dict(conn.execute("SELECT * FROM notifications WHERE id = ?", (cur.lastrowid,)).fetchone()))

        # 3. Optional WhatsApp (only if verified, NOT guest, BOTH enabled AND explicit consent)
        if can_send_external and prefs.get("whatsapp_enabled", False) and prefs.get("whatsapp_consent", False):
            wa_res = _send_via_whatsapp(user["phone_e164"], message)
            cur = conn.execute(
                """
                INSERT INTO notifications (
                    user_id, journey_id, event_type, dedupe_key, severity,
                    channel, language, title, message, delivery_status,
                    provider_name, provider_message_id, error_detail, is_read, created_at
                ) VALUES (?, ?, ?, ?, ?, 'whatsapp', ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    user_id,
                    journey_id,
                    event_type,
                    dedupe_key,
                    severity,
                    lang,
                    title,
                    message,
                    wa_res["delivery_status"],
                    wa_res["provider_name"],
                    wa_res["provider_message_id"],
                    wa_res["error_detail"],
                    ts,
                ),
            )
            created.append(dict(conn.execute("SELECT * FROM notifications WHERE id = ?", (cur.lastrowid,)).fetchone()))

        conn.commit()
        return created
    finally:
        conn.close()


def list_notifications(user_id: int, limit: int = 50) -> List[Dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT * FROM notifications
            WHERE user_id = ?
            ORDER BY
                CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
                id DESC
            LIMIT ?
            """,
            (user_id, limit),
        ).fetchall()
        return [
            {**dict(r), "is_read": bool(r["is_read"])}
            for r in rows
        ]
    finally:
        conn.close()
