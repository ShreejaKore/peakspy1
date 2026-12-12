"""Main FastAPI application for Adult Literacy Platform - Voice Assistant Mascot backend."""

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.models import SessionLocal, init_db
import app.models_tracker  # noqa: F401 - registers tracker ORM tables on Base.metadata
from app.routers import mascot, tracker
from app.seed import seed_demo_data
from app.services.speech_router import speech_router

# Ensure static audio directory exists
STATIC_DIR = Path(__file__).resolve().parent / "static"
AUDIO_DIR = STATIC_DIR / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initializes database tables on startup, seeds demo data, and cleans up network clients on shutdown."""
    init_db()
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    yield
    await speech_router.close()


app = FastAPI(
    title="Adult Literacy Platform - Voice Assistant Mascot API",
    description=(
        "Production-ready backend for the empathetic, multimodal voice mascot companion. "
        "Supports Kannada (kn), Hindi (hi), Tamil (ta), and English (en), deterministic 4-step "
        "onboarding, real-time acoustic frustration estimation, and ubiquitous audio assistance."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# CORS setup for frontend development (e.g., React, Vite, Next.js)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static audio files for low-latency cached audio playback
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Register Routers
app.include_router(mascot.router)
app.include_router(tracker.router)


@app.get("/health", tags=["System"])
async def health_check():
    """System health check and status."""
    return {
        "status": "ok",
        "service": "mascot-voice-backend",
        "supported_languages": ["kn", "hi", "ta", "en"],
        "audio_cache_mounted": True,
    }
