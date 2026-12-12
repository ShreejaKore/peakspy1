"""Automated Early Dropout Risk Surveillance (DRI) Engine (Section 5.4.4)."""

from typing import Any, Dict, List
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel
from app.models_tracker import (
    AttendanceLogModel,
    CompetencyMilestoneModel,
    CounselingLogModel,
    StreakLogModel,
)

DRI_ALERT_THRESHOLD = 0.65


def compute_learner_dri(db: Session, profile: LearnerProfileModel) -> Dict[str, Any]:
    """Computes:
    DRI = 0.45 * (1 - A_rec / N_ses)
        + 0.30 * C_abs
        + 0.15 * (1 - M_ach / M_exp)
        + 0.10 * (1 - S_curr / 7)
    where >= 3 consecutive unexcused absences yields C_abs = 1.0.
    """
    # 1. Recent 4-week attendance ratio (A_rec / N_ses) & consecutive absences (C_abs)
    logs = (
        db.query(AttendanceLogModel)
        .filter(AttendanceLogModel.profile_id == profile.id)
        .order_by(AttendanceLogModel.session_date.desc(), AttendanceLogModel.timestamp.desc())
        .limit(12)
        .all()
    )

    n_ses = len(logs)
    if n_ses == 0:
        att_ratio = 1.0
        consecutive_abs = 0
    else:
        present_or_excused = sum(1 for l in logs if l.status in ("PRESENT", "EXCUSED"))
        att_ratio = present_or_excused / n_ses

        consecutive_abs = 0
        for l in logs:
            if l.status == "ABSENT":
                consecutive_abs += 1
            else:
                break

    if consecutive_abs >= 3:
        c_abs = 1.0
    elif consecutive_abs == 2:
        c_abs = 0.67
    elif consecutive_abs == 1:
        c_abs = 0.33
    else:
        c_abs = 0.0

    # 2. Milestone achievement velocity (M_ach / M_exp)
    milestones = (
        db.query(CompetencyMilestoneModel)
        .filter(CompetencyMilestoneModel.profile_id == profile.id)
        .all()
    )
    m_exp = max(1, len(milestones)) if milestones else 4
    m_ach = sum(1 for m in milestones if m.is_achieved) if milestones else 0
    milestone_ratio = min(1.0, m_ach / m_exp)

    # 3. Active weekly streak (S_curr / 7)
    streak = db.query(StreakLogModel).filter(StreakLogModel.profile_id == profile.id).first()
    s_curr = min(7, streak.current_streak) if streak else 1
    streak_ratio = s_curr / 7.0

    dri = (
        0.45 * (1.0 - att_ratio)
        + 0.30 * c_abs
        + 0.15 * (1.0 - milestone_ratio)
        + 0.10 * (1.0 - streak_ratio)
    )
    dri_rounded = round(max(0.0, min(1.0, dri)), 3)
    is_high_risk = dri_rounded >= DRI_ALERT_THRESHOLD

    latest_counseling = (
        db.query(CounselingLogModel)
        .filter(CounselingLogModel.profile_id == profile.id)
        .order_by(CounselingLogModel.created_at.desc())
        .first()
    )

    return {
        "profile_id": profile.id,
        "name": profile.name,
        "age": profile.age,
        "age_cohort": profile.age_cohort,
        "primary_language": profile.primary_language,
        "life_context": profile.life_context,
        "dri_score": dri_rounded,
        "high_priority_alert": is_high_risk,
        "components": {
            "attendance_ratio": round(att_ratio, 3),
            "sessions_recorded": n_ses,
            "consecutive_unexcused_absences": consecutive_abs,
            "c_abs_penalty": round(c_abs, 3),
            "milestones_achieved": m_ach,
            "milestones_expected": m_exp,
            "current_streak": streak.current_streak if streak else 1,
            "grace_tokens_remaining": streak.grace_tokens_remaining if streak else 2,
        },
        "last_counseling_at": (
            latest_counseling.created_at.isoformat() if latest_counseling else None
        ),
        "last_counseling_notes": latest_counseling.notes if latest_counseling else None,
    }


def compute_all_dri(db: Session) -> List[Dict[str, Any]]:
    """Computes DRI for all learners, sorted highest risk first."""
    profiles = db.query(LearnerProfileModel).all()
    results = [compute_learner_dri(db, p) for p in profiles]
    results.sort(key=lambda r: r["dri_score"], reverse=True)
    return results
