"""Per-user Learner & Volunteer Authentication and Onboarding Completion endpoints."""

import hashlib
import json
import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel, get_db
from app.services.adaptive_engine import get_or_init_adaptive_state
from app.services.past_gen import generate_and_persist_timetable
from app.services.streak_engine import get_or_init_streak

router = APIRouter(prefix="/api", tags=["Authentication & Onboarding"])


def _hash_password(password: str) -> str:
    return hashlib.sha256(f"fluent_salt::{password}".encode("utf-8")).hexdigest()


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)
    email: str = Field(..., min_length=3, max_length=128)
    password: str = Field(..., min_length=4, max_length=128)
    preferred_language: str = Field("en")


class LoginRequest(BaseModel):
    email: str
    password: str


class VolunteerLoginRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = "Coordinator"


class CompleteOnboardingRequest(BaseModel):
    age: int = 35
    age_cohort: str = "36-55"
    life_context: str = "MARKET"
    target_tracks: List[str] = ["READING_WRITING", "NUMERACY"]
    weekly_available_hours: int = 5
    preferred_slot: str = "EVENING"
    preferred_language: Optional[str] = None


@router.post("/auth/register")
def register_learner(payload: RegisterRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    email_norm = payload.email.strip().lower()
    existing = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == email_norm).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    profile_id = f"lrn_{uuid.uuid4().hex[:10]}"
    profile = LearnerProfileModel(
        id=profile_id,
        session_id=f"sess_{uuid.uuid4().hex[:10]}",
        name=payload.name.strip(),
        email=email_norm,
        password_hash=_hash_password(payload.password),
        age=35,
        age_cohort="36-55",
        primary_language=payload.preferred_language,
        life_context="FAMILY",
        baseline_literacy="{}",
        target_tracks=json.dumps([]),
        weekly_available_hours=4,
        preferred_slot="EVENING",
        day_1_streak_active=True,
        onboarding_completed=False,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)

    for subj in ["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"]:
        get_or_init_adaptive_state(db, profile.id, subj)
    get_or_init_streak(db, profile.id)

    return {
        "profile_id": profile.id,
        "name": profile.name,
        "email": profile.email,
        "preferred_language": profile.primary_language,
        "onboarding_completed": False,
    }


@router.post("/auth/login")
def login_learner(payload: LoginRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    email_norm = payload.email.strip().lower()
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == email_norm).first()
    if not profile or profile.password_hash != _hash_password(payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    from app.services.activity_logger import record_learner_activity
    record_learner_activity(db, profile.id, event_type="login")

    return {
        "profile_id": profile.id,
        "name": profile.name,
        "email": profile.email,
        "preferred_language": profile.primary_language,
        "onboarding_completed": bool(profile.onboarding_completed),
    }


@router.post("/auth/volunteer-login")
def login_volunteer(payload: VolunteerLoginRequest) -> Dict[str, Any]:
    if not payload.email.strip() or len(payload.password) < 4:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid volunteer credentials.")
    return {
        "role": "volunteer",
        "name": (payload.name or "Coordinator").strip(),
        "email": payload.email.strip().lower(),
    }


@router.post("/learners/{profile_id}/complete-onboarding")
def complete_onboarding(
    profile_id: str,
    payload: CompleteOnboardingRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learner profile not found")

    profile.age = payload.age
    profile.age_cohort = payload.age_cohort
    profile.life_context = payload.life_context
    profile.target_tracks = json.dumps(payload.target_tracks or ["READING_WRITING"])
    profile.weekly_available_hours = payload.weekly_available_hours
    profile.preferred_slot = payload.preferred_slot
    if payload.preferred_language:
        profile.primary_language = payload.preferred_language
    profile.onboarding_completed = True
    db.commit()
    db.refresh(profile)

    slots = generate_and_persist_timetable(
        db=db,
        profile=profile,
        selected_subjects=payload.target_tracks or ["READING_WRITING"],
        weekly_hours=payload.weekly_available_hours,
        preferred_slot=payload.preferred_slot,
    )

    return {
        "status": "completed",
        "profile": profile.to_dict(),
        "timetable_slots": len(slots),
    }


class LearnerOnboardingPayload(BaseModel):
    profile_id: Optional[str] = "demo-shreeja-kore"
    preferred_language: str = "en"
    age_group: str = "36-55"
    chosen_subjects: List[str] = ["READING_WRITING", "NUMERACY"]
    weekly_frequency: int = 5
    free_time_slot: str = "EVENING"


class LanguageUpdatePayload(BaseModel):
    profile_id: Optional[str] = "demo-shreeja-kore"
    preferred_language: str


def _norm_subject(s: str) -> str:
    low = (s or "").lower()
    if "math" in low or "num" in low:
        return "NUMERACY"
    if "dig" in low or "phone" in low:
        return "DIGITAL_PHONE"
    return "READING_WRITING"


@router.post("/learner/onboarding")
@router.put("/learner/preferences")
def save_learner_onboarding(payload: LearnerOnboardingPayload, db: Session = Depends(get_db)) -> Dict[str, Any]:
    pid = payload.profile_id or "demo-shreeja-kore"
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == pid).first()
    if not profile:
        profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == "shreejakore@gmail.com").first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learner profile not found")

    norm_subjects = [_norm_subject(s) for s in (payload.chosen_subjects or ["READING_WRITING"])]
    age_map = {"18-35": 26, "36-55": 44, "55+": 62, "56+": 62}
    slot_norm = "MORNING" if "morn" in payload.free_time_slot.lower() else ("AFTERNOON" if "after" in payload.free_time_slot.lower() else "EVENING")

    profile.primary_language = payload.preferred_language
    profile.age_cohort = "56+" if payload.age_group == "55+" else payload.age_group
    profile.age = age_map.get(payload.age_group, 40)
    profile.target_tracks = json.dumps(norm_subjects)
    profile.weekly_available_hours = max(2, min(14, payload.weekly_frequency))
    profile.preferred_slot = slot_norm
    profile.onboarding_completed = True
    db.commit()
    db.refresh(profile)

    slots = generate_and_persist_timetable(
        db=db,
        profile_id=profile.id,
        selected_tracks=norm_subjects,
        weekly_hours=profile.weekly_available_hours,
        preferred_slot=slot_norm,
    )
    return {
        "status": "saved",
        "preferred_language": profile.primary_language,
        "age_group": profile.age_cohort,
        "chosen_subjects": norm_subjects,
        "weekly_frequency": profile.weekly_available_hours,
        "free_time_slot": profile.preferred_slot,
        "curated_timetable": [
            {
                "session_id": s.session_id,
                "day_of_week": s.day_of_week,
                "subject_code": s.subject_code,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "duration_mins": s.duration_mins,
            }
            for s in slots
        ],
        "onboarding_completed": True,
    }


@router.patch("/learner/language")
def update_learner_language(payload: LanguageUpdatePayload, db: Session = Depends(get_db)) -> Dict[str, Any]:
    pid = payload.profile_id or "demo-shreeja-kore"
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == pid).first()
    if not profile:
        profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == "shreejakore@gmail.com").first()
    if profile:
        profile.primary_language = payload.preferred_language
        db.commit()
    return {"status": "updated", "preferred_language": payload.preferred_language}


@router.get("/learner/dashboard")
def get_learner_dashboard(profile_id: Optional[str] = "demo-shreeja-kore", db: Session = Depends(get_db)) -> Dict[str, Any]:
    from app.models_tracker import TimetableSlotModel
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == "shreejakore@gmail.com").first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learner profile not found")

    streak = get_or_init_streak(db, profile.id)
    slots = db.query(TimetableSlotModel).filter(TimetableSlotModel.profile_id == profile.id).all()
    try:
        chosen = json.loads(profile.target_tracks or "[]")
    except Exception:
        chosen = ["READING_WRITING"]

    return {
        "profile_id": profile.id,
        "name": profile.name,
        "email": profile.email,
        "preferred_language": profile.primary_language,
        "age_group": profile.age_cohort,
        "chosen_subjects": chosen,
        "weekly_frequency": profile.weekly_available_hours,
        "free_time_slot": profile.preferred_slot,
        "onboarding_completed": bool(profile.onboarding_completed),
        "curated_timetable": [
            {
                "session_id": s.session_id,
                "day_of_week": s.day_of_week,
                "subject_code": s.subject_code,
                "subject_label": s.subject_code.replace("_", " ").title(),
                "start_time": s.start_time,
                "end_time": s.end_time,
                "duration_mins": s.duration_mins,
                "is_volunteer_synced": bool(s.is_volunteer_synced),
            }
            for s in slots
        ],
        "streak": {
            "current_streak": streak.current_streak,
            "max_streak": streak.max_streak,
            "grace_tokens_remaining": streak.grace_tokens_remaining,
        },
    }
