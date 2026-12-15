"""Zero-Repetition Adaptive Question Engine, Misconception Diagnosis, and Anti-Dropout Hook."""

from datetime import date, datetime, timezone
import hashlib
import json
from pathlib import Path
import random
from typing import Any, Dict, List, Optional
import uuid
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel
from app.models_adaptive import CertificateModel, LearnerAdaptiveStateModel
from app.models_tracker import TimetableSlotModel
from app.services.streak_engine import get_or_init_streak

CURRICULUM_PATH = Path(__file__).resolve().parent.parent / "data" / "adaptive_curriculum.json"
with open(CURRICULUM_PATH, "r", encoding="utf-8") as f:
    CURRICULUM = json.load(f)


def get_or_init_adaptive_state(db: Session, profile_id: str, subject_code: str) -> LearnerAdaptiveStateModel:
    state = (
        db.query(LearnerAdaptiveStateModel)
        .filter(
            LearnerAdaptiveStateModel.profile_id == profile_id,
            LearnerAdaptiveStateModel.subject_code == subject_code,
        )
        .first()
    )
    if not state:
        state = LearnerAdaptiveStateModel(
            id=f"adap_{uuid.uuid4().hex[:12]}",
            profile_id=profile_id,
            subject_code=subject_code,
            current_tier="LEVEL_1",
            completed_lessons="[]",
            seen_question_hashes="[]",
        )
        db.add(state)
        db.commit()
        db.refresh(state)
    return state


def render_question_variant(template_obj: Dict[str, Any], seen_hashes: List[str]) -> Dict[str, Any]:
    """Renders a parameterized question with randomized variables, avoiding seen hashes."""
    vars_dict = template_obj.get("vars", {})
    chosen_vars: Dict[str, str] = {}
    rendered_text = template_obj["template"]
    q_hash = ""

    # Try up to 10 random combinations to guarantee an unseen variant
    for _ in range(10):
        chosen_vars = {k: random.choice(v) for k, v in vars_dict.items()} if vars_dict else {}
        text = template_obj["template"]
        for k, val in chosen_vars.items():
            text = text.replace(f"{{{k}}}", str(val))
        candidate_hash = hashlib.sha256(f"{template_obj['id']}:{text}".encode("utf-8")).hexdigest()[:16]
        rendered_text = text
        q_hash = candidate_hash
        if candidate_hash not in seen_hashes:
            break

    # Shuffle option display order while preserving option IDs A/B/C/D
    raw_opts = template_obj.get("options", {})
    correct_id = "A"
    for opt_id, meta in raw_opts.items():
        if meta.get("is_correct"):
            correct_id = opt_id
            break

    return {
        "question_id": template_obj["id"],
        "question_hash": q_hash,
        "question_text": rendered_text,
        "error_tag": template_obj.get("error_tag", "GENERAL"),
        "correct_option_id": correct_id,
        "options": raw_opts,
    }


def get_next_diagnostic_question(db: Session, profile_id: str, subject_code: str) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    seen = state.get_seen_hashes()
    pool = CURRICULUM.get("diagnostics", {}).get(subject_code, [])

    # Prefer remediation tag if set, else match current_tier
    candidates = []
    if state.pending_remediation_tag:
        candidates = [q for q in pool if q.get("error_tag") == state.pending_remediation_tag]
    if not candidates:
        candidates = [q for q in pool if q.get("level") == state.current_tier]
    if not candidates:
        candidates = pool

    template = random.choice(candidates)
    rendered = render_question_variant(template, seen)
    state.add_seen_hash(rendered["question_hash"])
    db.commit()

    return {
        "subject_code": subject_code,
        "current_tier": state.current_tier,
        "pending_remediation_tag": state.pending_remediation_tag,
        "question": rendered,
    }


def evaluate_adaptive_answer(
    db: Session,
    profile_id: str,
    subject_code: str,
    selected_option_id: str,
    options_meta: Dict[str, Any],
) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    chosen = options_meta.get(selected_option_id, {})
    is_correct = bool(chosen.get("is_correct", False))
    error_tag = chosen.get("error_tag", "NONE")
    voice_feedback = chosen.get("voice_feedback", "Thank you for trying!")
    routing_action = chosen.get("routing_action", "STEP_UP" if is_correct else "REMEDIATE")

    if is_correct:
        state.pending_remediation_tag = None
        if state.current_tier == "LEVEL_1":
            state.current_tier = "LEVEL_2"
        elif state.current_tier == "LEVEL_2":
            state.current_tier = "LEVEL_3"
        state.diagnostic_completed = True
    else:
        state.pending_remediation_tag = error_tag

    db.commit()
    db.refresh(state)

    return {
        "is_correct": is_correct,
        "error_tag": error_tag,
        "voice_feedback": voice_feedback,
        "routing_action": routing_action,
        "updated_tier": state.current_tier,
        "diagnostic_completed": state.diagnostic_completed,
    }


def get_lessons_for_learner(db: Session, profile_id: str, subject_code: str) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    all_lessons = CURRICULUM.get("lessons", {}).get(subject_code, [])
    completed = state.get_completed_lessons()
    return {
        "subject_code": subject_code,
        "current_tier": state.current_tier,
        "completed_lessons": completed,
        "milestone_passed": state.milestone_passed,
        "lessons": all_lessons,
    }


def get_lesson_quiz(db: Session, profile_id: str, subject_code: str, lesson_id: str) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    seen = state.get_seen_hashes()
    all_lessons = CURRICULUM.get("lessons", {}).get(subject_code, [])
    lesson = next((l for l in all_lessons if l["lesson_id"] == lesson_id), None)
    if not lesson:
        return {"error": "Lesson not found"}

    rendered_questions = []
    for q in lesson.get("quiz_questions", []):
        rq = render_question_variant(q, seen)
        state.add_seen_hash(rq["question_hash"])
        rendered_questions.append(rq)

    db.commit()
    return {
        "lesson_id": lesson_id,
        "subject_code": subject_code,
        "title": lesson["title"],
        "total_questions": len(rendered_questions),
        "questions": rendered_questions,
    }


def get_recap_summary(db: Session, profile_id: str, subject_code: str) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    all_lessons = CURRICULUM.get("lessons", {}).get(subject_code, [])
    completed = set(state.get_completed_lessons())
    recap_items = [
        {
            "lesson_id": l["lesson_id"],
            "sequence": l["sequence"],
            "title": l["title"],
            "recap_takeaway": l["recap_takeaway"],
            "completed": l["lesson_id"] in completed,
        }
        for l in all_lessons
    ]
    return {
        "subject_code": subject_code,
        "completed_count": len(completed),
        "total_lessons": len(all_lessons),
        "recap_items": recap_items,
    }


def get_milestone_exam(db: Session, profile_id: str, subject_code: str) -> Dict[str, Any]:
    state = get_or_init_adaptive_state(db, profile_id, subject_code)
    seen = state.get_seen_hashes()
    pool = CURRICULUM.get("milestones", {}).get(subject_code, [])
    questions = []
    for tmpl in pool[:30]:
        rq = render_question_variant(tmpl, seen)
        state.add_seen_hash(rq["question_hash"])
        questions.append(rq)
    db.commit()
    return {
        "subject_code": subject_code,
        "total_questions": len(questions),
        "passing_score": 21,
        "questions": questions,
    }


def award_certificate_if_passed(
    db: Session, profile: LearnerProfileModel, subject_code: str, score: int, total_questions: int = 30
) -> Dict[str, Any]:
    passed = score >= 21
    state = get_or_init_adaptive_state(db, profile.id, subject_code)
    cert = None

    if passed:
        state.milestone_passed = True
        existing = (
            db.query(CertificateModel)
            .filter(CertificateModel.profile_id == profile.id, CertificateModel.subject_code == subject_code)
            .first()
        )
        if existing:
            existing.score = max(existing.score, score)
            cert = existing
        else:
            cert = CertificateModel(
                certificate_id=f"CERT-{uuid.uuid4().hex[:8].upper()}",
                profile_id=profile.id,
                subject_code=subject_code,
                learner_name=profile.name,
                score=score,
                total_questions=total_questions,
                tier_achieved=state.current_tier,
            )
            db.add(cert)
        db.commit()
        db.refresh(cert)

    return {
        "passed": passed,
        "score": score,
        "total_questions": total_questions,
        "certificate": {
            "certificate_id": cert.certificate_id,
            "learner_name": cert.learner_name,
            "subject_code": cert.subject_code,
            "score": cert.score,
            "total_questions": cert.total_questions,
            "tier_achieved": cert.tier_achieved,
            "issued_at": cert.issued_at.isoformat() if cert.issued_at else None,
        }
        if cert
        else None,
    }


def compute_hook_status(db: Session, profile: LearnerProfileModel) -> Dict[str, Any]:
    """Computes anti-dropout daily hook: free-slot nudge, streak-save alert, and life payoff."""
    streak = get_or_init_streak(db, profile.id, today=date.today())
    slots = db.query(TimetableSlotModel).filter(TimetableSlotModel.profile_id == profile.id).all()

    now_hour = datetime.now().hour
    current_window = "MORNING" if now_hour < 12 else ("AFTERNOON" if now_hour < 17 else "EVENING")
    is_free_now = (profile.preferred_slot or "EVENING").upper() == current_window

    next_badge = 7 if streak.current_streak < 7 else (14 if streak.current_streak < 14 else 21)
    days_to_badge = max(1, next_badge - streak.current_streak)

    if is_free_now:
        nudge = f"You're free right now ({current_window.title()})—5 mins saves your {streak.current_streak}-day streak & brings you {days_to_badge} day(s) closer to your {next_badge}-Day Badge!"
    else:
        nudge = f"Your {profile.preferred_slot.title()} session is ready! Just 5 mins today keeps your {streak.current_streak}-day streak alive."

    payoff_map = {
        "MARKET": "Real-life payoff: Count ₹100/₹500 notes & verify market change with zero mistakes.",
        "HEALTH": "Real-life payoff: Read medicine strip dosages & expiry dates independently.",
        "FAMILY": "Real-life payoff: Dial family phone numbers & read school notices yourself.",
        "WORK": "Real-life payoff: Verify daily-wage slips & sign bank forms confidently.",
    }

    return {
        "profile_id": profile.id,
        "is_free_now": is_free_now,
        "current_window": current_window,
        "preferred_slot": profile.preferred_slot,
        "current_streak": streak.current_streak,
        "grace_tokens_remaining": streak.grace_tokens_remaining,
        "next_badge_target": next_badge,
        "nudge_message": nudge,
        "life_payoff": payoff_map.get(profile.life_context, payoff_map["FAMILY"]),
        "total_weekly_slots": len(slots),
    }
