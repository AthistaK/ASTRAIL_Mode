"""FOG MODE – Smart Train Connection Assistant FastAPI application."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import init_db
from app.routes.journey import router as journey_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="FOG MODE – Smart Train Connection Assistant API",
    version="1.0.0",
    description=(
        "Demo simulation backend for single-passenger connecting train risk "
        "calculation and recovery suggestions. Not connected to live railway APIs."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(journey_router)


@app.get("/health")
def health_check():
    return {"status": "ok", "mode": "demo-simulation"}
