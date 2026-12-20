"""Environment-based configuration for FOG MODE 2.0.

Loads optional `backend/.env` values (stdlib only, no extra dependency) without
overwriting already-exported environment variables. No secrets are hardcoded.
"""

import os
import secrets


def _load_dotenv_if_present() -> None:
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
    if not os.path.exists(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
    except OSError:
        pass


_load_dotenv_if_present()


def _env_bool(name: str, default: bool = False) -> bool:
    val = os.environ.get(name)
    if val is None:
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


def _load_or_create_dev_secret() -> str:
    """Persist a local dev-only secret so OTPs remain valid across backend restarts."""
    env_secret = os.environ.get("FOG_MODE_OTP_SECRET", "").strip()
    if env_secret:
        return env_secret

    is_prod = os.environ.get("FOG_MODE_ENV", "development").lower() == "production"
    if is_prod:
        raise RuntimeError(
            "FOG_MODE_OTP_SECRET environment variable must be set in production."
        )

    secret_file = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".dev_otp_secret")
    try:
        if os.path.exists(secret_file):
            with open(secret_file, "r", encoding="utf-8") as f:
                existing = f.read().strip()
                if len(existing) >= 32:
                    return existing
        generated = secrets.token_hex(32)
        with open(secret_file, "w", encoding="utf-8") as f:
            f.write(generated)
        return generated
    except OSError:
        return secrets.token_hex(32)


class Settings:
    APP_ENV: str = os.environ.get("FOG_MODE_ENV", "development")
    IS_PRODUCTION: bool = APP_ENV.lower() == "production"

    OTP_SECRET_KEY: str = _load_or_create_dev_secret()
    DEV_EXPOSE_OTP: bool = _env_bool("FOG_MODE_DEV_EXPOSE_OTP", default=not IS_PRODUCTION)
    PROTOTYPE_GUEST_ENTRY_ENABLED: bool = _env_bool(
        "FOG_MODE_PROTOTYPE_GUEST_ENTRY", default=not IS_PRODUCTION
    )

    OTP_EXPIRE_SECONDS: int = int(os.environ.get("FOG_MODE_OTP_EXPIRE_SECONDS", "300"))
    OTP_RESEND_COOLDOWN_SECONDS: int = int(os.environ.get("FOG_MODE_OTP_COOLDOWN_SECONDS", "30"))
    OTP_MAX_REQUESTS_PER_WINDOW: int = int(os.environ.get("FOG_MODE_OTP_MAX_PER_WINDOW", "5"))
    OTP_RATE_WINDOW_SECONDS: int = int(os.environ.get("FOG_MODE_OTP_WINDOW_SECONDS", "900"))
    OTP_MAX_ATTEMPTS: int = int(os.environ.get("FOG_MODE_OTP_MAX_ATTEMPTS", "5"))
    SESSION_EXPIRE_DAYS: int = int(os.environ.get("FOG_MODE_SESSION_DAYS", "14"))

    DB_PATH: str = os.environ.get(
        "FOG_MODE_DB_PATH",
        os.path.join(os.path.dirname(os.path.dirname(__file__)), "fog_mode.db"),
    )

    SMS_PROVIDER: str = os.environ.get("FOG_MODE_SMS_PROVIDER", "dev").lower()
    TWILIO_ACCOUNT_SID: str = os.environ.get("TWILIO_ACCOUNT_SID", "")
    TWILIO_AUTH_TOKEN: str = os.environ.get("TWILIO_AUTH_TOKEN", "")
    TWILIO_FROM_NUMBER: str = os.environ.get("TWILIO_FROM_NUMBER", "")
    TWILIO_WHATSAPP_FROM: str = os.environ.get("TWILIO_WHATSAPP_FROM", "")
    MSG91_AUTH_KEY: str = os.environ.get("MSG91_AUTH_KEY", "")
    MSG91_TEMPLATE_ID: str = os.environ.get("MSG91_TEMPLATE_ID", "")

    TESSERACT_CMD: str = os.environ.get("TESSERACT_CMD", "")
    OCR_SPACE_API_KEY: str = os.environ.get("OCR_SPACE_API_KEY", "")
    MAX_TICKET_UPLOAD_BYTES: int = 8 * 1024 * 1024

    RAILWAY_PROVIDER: str = os.environ.get("FOG_MODE_RAILWAY_PROVIDER", "demo").lower()
    RAILWAY_API_KEY: str = os.environ.get("FOG_MODE_RAILWAY_API_KEY", "")
    RAILWAY_API_BASE_URL: str = os.environ.get("FOG_MODE_RAILWAY_API_BASE_URL", "")

    ALLOWED_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.environ.get(
            "FOG_MODE_ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        ).split(",")
        if origin.strip()
    ]


settings = Settings()
