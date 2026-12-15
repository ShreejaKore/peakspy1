"""Database models and Pydantic schemas for the Voice Assistant Mascot module."""

from datetime import datetime, timezone
import json
import uuid
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import declarative_base, sessionmaker, scoped_session

DATABASE_URL = "sqlite:///./mascot_sessions.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)
SessionLocal = scoped_session(sessionmaker(autocommit=False, autoflush=False, bind=engine))
Base = declarative_base()


# ---------------------------------------------------------
# SQLAlchemy ORM Models
# ---------------------------------------------------------
class OnboardingSessionModel(Base):
    """Tracks state and accumulated draft data for a user's multi-step onboarding."""
    __tablename__ = "onboarding_sessions"

    session_id = Column(String(64), primary_key=True, index=True)
    current_state = Column(String(32), nullable=False, default="STATE_WELCOME")
    language = Column(String(8), nullable=False, default="en")
    age_cohort = Column(String(16), nullable=True)
    context_tag = Column(String(32), nullable=True)
    draft_data = Column(Text, nullable=False, default="{}")
    history = Column(Text, nullable=False, default="[]")
    retry_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    def get_draft(self) -> Dict[str, Any]:
        try:
            return json.loads(self.draft_data or "{}")
        except Exception:
            return {}

    def set_draft(self, data: Dict[str, Any]) -> None:
        self.draft_data = json.dumps(data, ensure_ascii=False)

    def get_history(self) -> List[Dict[str, Any]]:
        try:
            return json.loads(self.history or "[]")
        except Exception:
            return []

    def append_history(self, event: Dict[str, Any]) -> None:
        hist = self.get_history()
        hist.append(event)
        self.history = json.dumps(hist, ensure_ascii=False)


class LearnerProfileModel(Base):
    """Completed learner profile ready for the timetable generator & curriculum engine."""
    __tablename__ = "learner_profiles"

    id = Column(String(64), primary_key=True, index=True)
    session_id = Column(String(64), nullable=False, index=True)
    name = Column(String(128), nullable=False)
    age = Column(Integer, nullable=False)
    age_cohort = Column(String(16), nullable=False)
    primary_language = Column(String(8), nullable=False)
    life_context = Column(String(32), nullable=False)
    baseline_literacy = Column(Text, nullable=False, default="{}")
    target_tracks = Column(Text, nullable=False, default="[]")
    weekly_available_hours = Column(Integer, nullable=False, default=4)
    preferred_slot = Column(String(32), nullable=False, default="EVENING")
    day_1_streak_active = Column(Boolean, default=True)
    voice_pin = Column(String(16), nullable=True, default="1234")
    is_verified = Column(Boolean, default=False)
    email = Column(String(128), unique=True, index=True, nullable=True)
    password_hash = Column(String(128), nullable=True)
    onboarding_completed = Column(Boolean, default=True)
    daily_activity_log = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    def get_daily_log(self) -> Dict[str, Any]:
        try:
            data = json.loads(self.daily_activity_log or "{}")
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def set_daily_log(self, log: Dict[str, Any]) -> None:
        self.daily_activity_log = json.dumps(log or {}, ensure_ascii=False)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "session_id": self.session_id,
            "name": self.name,
            "age": self.age,
            "age_cohort": self.age_cohort,
            "primary_language": self.primary_language,
            "life_context": self.life_context,
            "baseline_literacy": json.loads(self.baseline_literacy or "{}"),
            "target_tracks": json.loads(self.target_tracks or "[]"),
            "weekly_available_hours": self.weekly_available_hours,
            "preferred_slot": self.preferred_slot,
            "day_1_streak_active": self.day_1_streak_active,
            "is_verified": bool(self.is_verified),
            "email": self.email,
            "onboarding_completed": bool(self.onboarding_completed),
            "daily_activity_log": self.get_daily_log(),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


def init_db() -> None:
    """Initialize database tables and safely migrate missing columns on SQLite."""
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(learner_profiles)").fetchall()]
        migrations = {
            "voice_pin": "ALTER TABLE learner_profiles ADD COLUMN voice_pin VARCHAR(16) DEFAULT '1234'",
            "is_verified": "ALTER TABLE learner_profiles ADD COLUMN is_verified BOOLEAN DEFAULT 0",
            "email": "ALTER TABLE learner_profiles ADD COLUMN email VARCHAR(128)",
            "password_hash": "ALTER TABLE learner_profiles ADD COLUMN password_hash VARCHAR(128)",
            "onboarding_completed": "ALTER TABLE learner_profiles ADD COLUMN onboarding_completed BOOLEAN DEFAULT 1",
            "daily_activity_log": "ALTER TABLE learner_profiles ADD COLUMN daily_activity_log TEXT DEFAULT '{}'",
        }
        for col_name, sql_stmt in migrations.items():
            if col_name not in cols:
                conn.exec_driver_sql(sql_stmt)


def get_db():
    """Dependency helper yielding DB session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------------------------------------------------------
# Pydantic v2 Schemas
# ---------------------------------------------------------
class ConfirmOption(BaseModel):
    """Visual confirmation button/icon option."""
    id: str
    label: str
    icon: Optional[str] = None
    value: Any = None


class MascotPayload(BaseModel):
    """Standardized response from the voice assistant mascot."""
    session_id: Optional[str] = None
    state: str
    mascot_emotion: str = Field(
        default="friendly",
        description="friendly, encouraging, celebrating, patient, thoughtful",
    )
    speech_text: str
    audio_url: Optional[str] = None
    parsed_entities: Dict[str, Any] = Field(default_factory=dict)
    confidence: float = 1.0
    requires_visual_confirm: bool = False
    confirm_options: Optional[List[ConfirmOption]] = None
    frustration_detected: bool = False
    next_action: str = Field(
        default="listen",
        description="listen, prompt_choice, show_dashboard, retry",
    )


class AudioMetricsInput(BaseModel):
    """Optional pre-computed acoustic metrics from the client or edge recorder."""
    pause_ratio: Optional[float] = None
    speech_rate: Optional[float] = None
    energy_variance: Optional[float] = None
    retry_count: Optional[int] = 0


class OnboardingStepRequest(BaseModel):
    """Request payload to progress onboarding state machine."""
    session_id: Optional[str] = None
    language: Optional[str] = "en"
    transcript: Optional[str] = None
    asr_confidence: Optional[float] = 1.0
    confirm_choice: Optional[str] = None
    audio_metrics: Optional[AudioMetricsInput] = None


class HelpRequest(BaseModel):
    """Request payload for ubiquitous contextual screen audio assistance."""
    screen_id: str
    language: str = "en"
    age_cohort: Optional[str] = None
    context_tag: Optional[str] = None


class ProsodyCheckRequest(BaseModel):
    """Direct request to evaluate acoustic frustration signals."""
    pause_ratio: Optional[float] = None
    speech_rate: Optional[float] = None
    energy_variance: Optional[float] = None
    retry_count: Optional[int] = 0


class ProsodyCheckResponse(BaseModel):
    """Result of prosody frustration analysis."""
    frustration_detected: bool
    frustration_score: float
    indicators: Dict[str, Any]
    encouragement_text: Optional[str] = None


class SpeakRequest(BaseModel):
    """Request to synthesize mascot audio."""
    text: str
    language: str = "en"
    speed: Optional[float] = 1.0


class SpeakResponse(BaseModel):
    """Result of TTS generation."""
    audio_url: str
    duration_estimate_sec: float
    cached: bool
    format: str = "audio/wav"


class TranscribeResponse(BaseModel):
    """Result of speech recognition."""
    transcript: str
    language: str
    confidence: float
    provider: str
    frustration_detected: bool = False
    frustration_score: float = 0.0


class LearnerProfileResponse(BaseModel):
    """Full learner profile generated upon completing onboarding."""
    id: str
    session_id: str
    name: str
    age: int
    age_cohort: str
    primary_language: str
    life_context: str
    baseline_literacy: Dict[str, Any]
    target_tracks: List[str]
    weekly_available_hours: int
    preferred_slot: str
    day_1_streak_active: bool
    created_at: Optional[str] = None
