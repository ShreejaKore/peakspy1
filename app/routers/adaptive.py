"""Adaptive Learning, Placement Quiz, Doubt Bell, Recap, Certificate, and Hook endpoints."""

from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel, get_db
from app.models_adaptive import (
    AdaptiveAnswerRequest,
    CertificateModel,
    LessonQuizSubmitRequest,
    MilestoneSubmitRequest,
    VoiceVerifyRequest,
)
from app.services.adaptive_engine import (
    award_certificate_if_passed,
    compute_hook_status,
    evaluate_adaptive_answer,
    get_lesson_quiz,
    get_lessons_for_learner,
    get_milestone_exam,
    get_next_diagnostic_question,
    get_or_init_adaptive_state,
    get_recap_summary,
)
from app.services.streak_engine import checkin_activity

router = APIRouter(prefix="/api", tags=["Adaptive Learning & Hook"])


def _get_profile_or_404(db: Session, profile_id: str) -> LearnerProfileModel:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learner profile not found")
    return profile


@router.post("/learners/{profile_id}/verify-pin", summary="Verify learner identity via 4-digit voice/tap PIN")
def verify_learner_pin(profile_id: str, payload: VoiceVerifyRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = _get_profile_or_404(db, profile_id)
    profile.voice_pin = payload.voice_pin
    profile.is_verified = True
    db.commit()
    db.refresh(profile)
    return {"status": "verified", "profile_id": profile.id, "is_verified": True}


@router.get("/learners/{profile_id}/hook-status", summary="Get real-time free-slot nudge and anti-dropout hook")
def get_hook_status(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = _get_profile_or_404(db, profile_id)
    return compute_hook_status(db, profile)


@router.get("/adaptive/{profile_id}/diagnostic", summary="Get next unseen placement diagnostic question")
def get_diagnostic(
    profile_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    return get_next_diagnostic_question(db, profile_id, subject)


@router.post("/adaptive/{profile_id}/answer", summary="Submit answer for per-option misconception diagnosis")
def submit_adaptive_answer(
    profile_id: str,
    payload: AdaptiveAnswerRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    return evaluate_adaptive_answer(
        db=db,
        profile_id=profile_id,
        subject_code=payload.subject_code,
        selected_option_id=payload.selected_option_id,
        options_meta=payload.options_meta,
    )


@router.get("/adaptive/{profile_id}/lessons", summary="Get level-matched lessons for a subject")
def list_adaptive_lessons(
    profile_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    return get_lessons_for_learner(db, profile_id, subject)


@router.get("/adaptive/{profile_id}/lessons/{lesson_id}/quiz", summary="Get 5 parameterized quiz questions for a lesson")
def get_lesson_quiz_endpoint(
    profile_id: str,
    lesson_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    res = get_lesson_quiz(db, profile_id, subject, lesson_id)
    if "error" in res:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=res["error"])
    return res


@router.post("/adaptive/{profile_id}/lessons/quiz/submit", summary="Submit 5-question lesson quiz & update streak")
def submit_lesson_quiz_endpoint(
    profile_id: str,
    payload: LessonQuizSubmitRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    state = get_or_init_adaptive_state(db, profile_id, payload.subject_code)
    completed = state.get_completed_lessons()
    if payload.lesson_id not in completed:
        completed.append(payload.lesson_id)
        state.set_completed_lessons(completed)
        db.commit()

    streak_res = checkin_activity(db, profile_id)
    from app.services.activity_logger import record_learner_activity
    record_learner_activity(
        db,
        profile_id=profile_id,
        event_type="lesson_completed",
        subject=payload.subject_code,
        lesson_id=payload.lesson_id,
        lesson_title=payload.lesson_id,
        score=payload.score,
        total_questions=payload.total_questions,
    )
    return {
        "status": "completed",
        "lesson_id": payload.lesson_id,
        "score": payload.score,
        "total_questions": payload.total_questions,
        "completed_lessons": completed,
        "streak": streak_res,
    }


@router.get("/adaptive/{profile_id}/recap", summary="Get quick recap of all lessons before 30-question exam")
def get_recap_endpoint(
    profile_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    return get_recap_summary(db, profile_id, subject)


@router.get("/adaptive/{profile_id}/milestone-exam", summary="Get 30-question comprehensive milestone exam")
def get_milestone_exam_endpoint(
    profile_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    return get_milestone_exam(db, profile_id, subject)


@router.post("/adaptive/{profile_id}/milestone-exam/submit", summary="Submit 30-question milestone exam & award certificate")
def submit_milestone_exam_endpoint(
    profile_id: str,
    payload: MilestoneSubmitRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    profile = _get_profile_or_404(db, profile_id)
    return award_certificate_if_passed(
        db=db,
        profile=profile,
        subject_code=payload.subject_code,
        score=payload.score,
        total_questions=payload.total_questions,
    )


@router.get("/adaptive/{profile_id}/certificate", summary="Get awarded completion certificate for a subject")
def get_certificate_endpoint(
    profile_id: str,
    subject: str = Query("READING_WRITING"),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    _get_profile_or_404(db, profile_id)
    cert = (
        db.query(CertificateModel)
        .filter(CertificateModel.profile_id == profile_id, CertificateModel.subject_code == subject)
        .first()
    )
    if not cert:
        return {"awarded": False, "certificate": None}
    return {
        "awarded": True,
        "certificate": {
            "certificate_id": cert.certificate_id,
            "learner_name": cert.learner_name,
            "subject_code": cert.subject_code,
            "score": cert.score,
            "total_questions": cert.total_questions,
            "tier_achieved": cert.tier_achieved,
            "issued_at": cert.issued_at.isoformat() if cert.issued_at else None,
        },
    }
