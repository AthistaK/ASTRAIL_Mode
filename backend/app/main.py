"""ASTRAIL – Predict. Inform. Protect. Recover. FastAPI application."""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import init_db
from app.services.aws_client import check_aws_health
from app.services.monitoring_worker import monitoring_worker
from app.routes.ai import router as ai_router
from app.routes.auth import router as auth_router
from app.routes.demo import router as demo_router
from app.routes.journey import router as legacy_journey_router
from app.routes.journeys_v2 import router as journeys_v2_router
from app.routes.notifications import router as notifications_router
from app.routes.user import router as user_router
from app.services.sms_simulator import init_demo_tables

logger = logging.getLogger("fog_mode")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    init_demo_tables()
    await monitoring_worker.start()
    try:
        yield
    finally:
        await monitoring_worker.stop()


app = FastAPI(
    title="ASTRAIL – Smart Train Connection Protection API",
    version="2.0.0",
    description=(
        "Intelligent railway connection monitoring platform with +91 OTP auth, "
        "in-memory OCR ticket extraction, multi-stop risk scoring, multilingual alerts, "
        "ASTRAIL AI assistant, and recovery planning."
    ),
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, _exc: Exception):
    logger.exception("Unhandled server exception")
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong. Please try again."},
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Preserved v1 endpoints
app.include_router(legacy_journey_router)

# ASTRAIL endpoints
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(journeys_v2_router)
app.include_router(notifications_router)
app.include_router(ai_router)
app.include_router(demo_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "version": "2.0.0",
        "env": settings.APP_ENV,
        "aws_enabled": settings.AWS_ENABLED,
        "monitoring_running": monitoring_worker.is_running,
    }


@app.get("/api/aws/health")
def aws_health_check():
    return check_aws_health()


@app.get("/api/monitoring/status")
def monitoring_status():
    return monitoring_worker.get_status()
