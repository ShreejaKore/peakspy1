"""Main FastAPI application for Adult Literacy Platform - Voice Assistant Mascot backend."""

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.models import init_db
from app.routers import mascot
from app.services.speech_router import speech_router

# Ensure static audio directory exists
STATIC_DIR = Path(__file__).resolve().parent / "static"
AUDIO_DIR = STATIC_DIR / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initializes database tables on startup and cleans up network clients on shutdown."""
    init_db()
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


@app.get("/health", tags=["System"])
async def health_check():
    """System health check and status."""
    return {
        "status": "ok",
        "service": "mascot-voice-backend",
        "supported_languages": ["kn", "hi", "ta", "en"],
        "audio_cache_mounted": True,
    }
