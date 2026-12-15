"""Main FastAPI application for Adult Literacy Platform - Voice Assistant Mascot backend."""

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.models import SessionLocal, init_db
import app.models_tracker  # noqa: F401 - registers tracker ORM tables on Base.metadata
import app.models_adaptive  # noqa: F401 - registers adaptive & certificate ORM tables on Base.metadata
from app.routers import adaptive, auth, mascot, tracker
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
    from app.services.gemini_engine import check_gemini_health
    check_gemini_health()
    db = SessionLocal()
    try:
        seed_demo_data(db)
        # Guarantee seeded Shreeja Kore account exists on every startup
        import hashlib, json
        from app.models import LearnerProfileModel
        shreeja_hash = hashlib.sha256(b"fluent_salt::qwerty").hexdigest()
        shreeja = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == "shreejakore@gmail.com").first()
        if not shreeja:
            shreeja = LearnerProfileModel(
                id="demo-shreeja-kore",
                session_id="sess-shreeja-kore",
                name="Shreeja Kore",
                email="shreejakore@gmail.com",
                password_hash=shreeja_hash,
                age=22,
                age_cohort="18-35",
                primary_language="en",
                life_context="WORK",
                baseline_literacy="{}",
                target_tracks=json.dumps(["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"]),
                weekly_available_hours=5,
                preferred_slot="EVENING",
                day_1_streak_active=True,
                onboarding_completed=False,
            )
            db.add(shreeja)
        else:
            shreeja.password_hash = shreeja_hash
        db.commit()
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
app.include_router(auth.router)
app.include_router(tracker.router)
app.include_router(adaptive.router)
app.include_router(tracker.router)


@app.post("/api/speech/tts", tags=["Speech"])
@app.post("/api/tts", tags=["Speech"])
async def tts_mpeg(payload: dict):
    """Synthesizes real audio/mpeg speech for en, kn, hi, ta, te, mr via gTTS."""
    text = (payload.get("text") or "").strip()
    lang = payload.get("language") or payload.get("lang") or "en"
    gtts_lang = lang if lang in {"en", "kn", "hi", "ta", "te", "mr"} else "en"
    if not text:
        return Response(content=b"", media_type="audio/mpeg")
    from gtts import gTTS
    import io
    buf = io.BytesIO()
    gTTS(text=text, lang=gtts_lang).write_to_fp(buf)
    audio_bytes = buf.getvalue()
    return Response(content=audio_bytes, media_type="audio/mpeg")


@app.post("/api/lesson/translate", tags=["Translation"])
async def translate_lesson_endpoint(payload: dict):
    """Translates full lesson (world, title, slides, quiz) into target_lang with disk cache."""
    from app.services.lesson_translator import translate_lesson_payload
    return translate_lesson_payload(payload)


@app.post("/api/translate/batch", tags=["Translation"])
async def translate_batch_endpoint(payload: dict):
    """Translates a list of UI/curriculum strings into target_lang with disk cache."""
    from app.services.lesson_translator import translate_batch
    texts = payload.get("texts") or []
    target_lang = payload.get("target_lang") or payload.get("language") or "en"
    return {"translations": translate_batch(texts, target_lang), "target_lang": target_lang}


@app.get("/health", tags=["System"])
async def health_check():
    """System health check and status."""
    return {
        "status": "ok",
        "service": "mascot-voice-backend",
        "supported_languages": ["kn", "hi", "ta", "en"],
        "audio_cache_mounted": True,
    }
