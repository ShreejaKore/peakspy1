"""SQLAlchemy models and Pydantic schemas for Adaptive Learning, Placement, and Certificates."""

from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text

from app.models import Base


class LearnerAdaptiveStateModel(Base):
    """Tracks per-subject adaptive tier, seen question hashes, and remediation state."""
    __tablename__ = "learner_adaptive_states"

    id = Column(String(64), primary_key=True, index=True)
    profile_id = Column(String(64), ForeignKey("learner_profiles.id"), nullable=False, index=True)
    subject_code = Column(String(32), nullable=False, index=True)  # READING_WRITING, NUMERACY, DIGITAL_PHONE
    current_tier = Column(String(16), nullable=False, default="LEVEL_1")  # LEVEL_1, LEVEL_2, LEVEL_3
    completed_lessons = Column(Text, nullable=False, default="[]")  # JSON list of lesson_ids
    seen_question_hashes = Column(Text, nullable=False, default="[]")  # JSON list of hashes (zero repetition)
    pending_remediation_tag = Column(String(64), nullable=True)
    diagnostic_completed = Column(Boolean, default=False)
    milestone_passed = Column(Boolean, default=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def get_completed_lessons(self) -> List[str]:
        try:
            return json.loads(self.completed_lessons or "[]")
        except Exception:
            return []

    def set_completed_lessons(self, lessons: List[str]) -> None:
        self.completed_lessons = json.dumps(list(dict.fromkeys(lessons)))

    def get_seen_hashes(self) -> List[str]:
        try:
            return json.loads(self.seen_question_hashes or "[]")
        except Exception:
            return []

    def add_seen_hash(self, q_hash: str) -> None:
        hashes = self.get_seen_hashes()
        if q_hash not in hashes:
            hashes.append(q_hash)
        # Keep recent 500 hashes to bound JSON size
        self.seen_question_hashes = json.dumps(hashes[-500:])


class CertificateModel(Base):
    """Stores completion certificates awarded upon passing the 30-question milestone exam."""
    __tablename__ = "certificates"

    certificate_id = Column(String(64), primary_key=True, index=True)
    profile_id = Column(String(64), ForeignKey("learner_profiles.id"), nullable=False, index=True)
    subject_code = Column(String(32), nullable=False, index=True)
    learner_name = Column(String(128), nullable=False)
    score = Column(Integer, nullable=False)
    total_questions = Column(Integer, nullable=False, default=30)
    tier_achieved = Column(String(16), nullable=False, default="LEVEL_3")
    issued_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ---------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------
class VoiceVerifyRequest(BaseModel):
    voice_pin: str = Field(..., min_length=4, max_length=8)


class AdaptiveAnswerRequest(BaseModel):
    subject_code: str
    question_hash: str
    selected_option_id: str  # "A", "B", "C", "D"
    correct_option_id: str
    options_meta: Dict[str, Any]


class LessonQuizSubmitRequest(BaseModel):
    subject_code: str
    lesson_id: str
    score: int
    total_questions: int = 5


class MilestoneSubmitRequest(BaseModel):
    subject_code: str
    score: int
    total_questions: int = 30
    recap_viewed: bool = False
