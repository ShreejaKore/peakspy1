"""Tracker, Timetable, Streak, Motivation, Attendance, and DRI Analytics endpoints."""

import csv
from datetime import date, datetime, timezone
import io
import json
from typing import Any, Dict, List
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel, get_db
from app.models_tracker import (
    AttendanceLogModel,
    AttendanceRollcallRequest,
    CompetencyMilestoneModel,
    CompetencyToggleRequest,
    CompleteOnboardingUpdateRequest,
    CounselingLogModel,
    CounselingRequest,
    StreakCheckinRequest,
    StreakResponse,
    TimetableGenerateRequest,
    TimetableGenerateResponse,
    TimetableSlotModel,
)
from app.seed import ensure_competencies_for_learner
from app.services.dri_engine import compute_all_dri, compute_learner_dri
from app.services.activity_logger import record_learner_activity, summarize_learner_progress
from app.services.motivation_engine import get_personalized_motivation
from app.services.past_gen import ALL_DAYS, SUBJECT_LABELS, generate_and_persist_timetable
from app.services.streak_engine import checkin_activity, evaluate_missed_day, get_or_init_streak

router = APIRouter(prefix="/api", tags=["Literacy Tracker & Coordinator"])


def _parse_date(date_str: str | None) -> date:
    if not date_str:
        return date.today()
    try:
        return date.fromisoformat(date_str)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid date format '{date_str}'. Use YYYY-MM-DD.",
        ) from exc


@router.get("/learners", summary="List all learners with streak, competency, and DRI summaries")
def list_learners(db: Session = Depends(get_db)) -> Dict[str, Any]:
    profiles = db.query(LearnerProfileModel).order_by(LearnerProfileModel.created_at.desc()).all()
    today = date.today()
    items: List[Dict[str, Any]] = []

    for p in profiles:
        ensure_competencies_for_learner(db, p.id)
        dri_info = compute_learner_dri(db, p)
        streak = get_or_init_streak(db, p.id, today=today)
        competencies = (
            db.query(CompetencyMilestoneModel)
            .filter(CompetencyMilestoneModel.profile_id == p.id)
            .all()
        )
        today_att = (
            db.query(AttendanceLogModel)
            .filter(
                AttendanceLogModel.profile_id == p.id,
                AttendanceLogModel.session_date == today,
            )
            .first()
        )

        progress_summary = summarize_learner_progress(db, p)

        items.append(
            {
                **p.to_dict(),
                "progress_summary": progress_summary,
                "dri_score": dri_info["dri_score"],
                "high_priority_alert": dri_info["high_priority_alert"],
                "dri_components": dri_info["components"],
                "last_counseling_at": dri_info["last_counseling_at"],
                "last_counseling_notes": dri_info["last_counseling_notes"],
                "today_attendance": today_att.status if today_att else None,
                "streak": {
                    "current_streak": streak.current_streak,
                    "max_streak": streak.max_streak,
                    "grace_tokens_remaining": streak.grace_tokens_remaining,
                    "milestone_badges": streak.get_badges(),
                },
                "competencies": [
                    {
                        "milestone_id": c.milestone_id,
                        "competency_category": c.competency_category,
                        "is_achieved": c.is_achieved,
                        "achieved_date": c.achieved_date.isoformat() if c.achieved_date else None,
                    }
                    for c in competencies
                ],
            }
        )

    return {"count": len(items), "learners": items}


@router.get("/learners/{profile_id}", summary="Get single learner profile with full tracker state")
def get_learner(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    ensure_competencies_for_learner(db, profile.id)
    streak = get_or_init_streak(db, profile.id)
    dri_info = compute_learner_dri(db, profile)
    competencies = (
        db.query(CompetencyMilestoneModel)
        .filter(CompetencyMilestoneModel.profile_id == profile.id)
        .all()
    )

    return {
        **profile.to_dict(),
        "dri": dri_info,
        "streak": {
            "current_streak": streak.current_streak,
            "max_streak": streak.max_streak,
            "grace_tokens_remaining": streak.grace_tokens_remaining,
            "milestone_badges": streak.get_badges(),
        },
        "competencies": [
            {
                "milestone_id": c.milestone_id,
                "competency_category": c.competency_category,
                "is_achieved": c.is_achieved,
            }
            for c in competencies
        ],
    }


@router.post("/learners/complete-onboarding", summary="Finalize tracks/hours, init Day 1 streak, and generate PAST-Gen timetable")
def complete_onboarding(request: CompleteOnboardingUpdateRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    profile.target_tracks = json.dumps(request.selected_tracks)
    profile.weekly_available_hours = request.weekly_hours
    profile.preferred_slot = request.preferred_slot.upper()
    profile.day_1_streak_active = True
    db.commit()

    ensure_competencies_for_learner(db, profile.id)
    streak = get_or_init_streak(db, profile.id)
    timetable = generate_and_persist_timetable(
        db=db,
        profile_id=profile.id,
        selected_tracks=request.selected_tracks,
        weekly_hours=request.weekly_hours,
        preferred_slot=request.preferred_slot,
        available_days=request.available_days,
    )

    return {
        "profile": profile.to_dict(),
        "timetable": timetable,
        "streak": {
            "current_streak": streak.current_streak,
            "max_streak": streak.max_streak,
            "grace_tokens_remaining": streak.grace_tokens_remaining,
            "milestone_badges": streak.get_badges(),
        },
    }


# ---------------------------------------------------------
# 1. PAST-Gen Timetable Solver Endpoints
# ---------------------------------------------------------
@router.post(
    "/timetable/generate",
    response_model=TimetableGenerateResponse,
    summary="Generate personalized 45-min micro-session weekly timetable (PAST-Gen)",
)
def generate_timetable(request: TimetableGenerateRequest, db: Session = Depends(get_db)):
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    profile.target_tracks = json.dumps(request.selected_tracks)
    profile.weekly_available_hours = request.weekly_hours
    profile.preferred_slot = request.preferred_slot.upper()
    db.commit()

    return generate_and_persist_timetable(
        db=db,
        profile_id=request.profile_id,
        selected_tracks=request.selected_tracks,
        weekly_hours=request.weekly_hours,
        preferred_slot=request.preferred_slot,
        available_days=request.available_days,
        batch_id=request.batch_id or "BLR_RURAL_B1",
    )


@router.get("/timetable/{profile_id}", summary="Fetch generated weekly timetable for a learner")
def get_timetable(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    slots = (
        db.query(TimetableSlotModel)
        .filter(TimetableSlotModel.profile_id == profile_id)
        .all()
    )
    slots.sort(key=lambda s: (ALL_DAYS.index(s.day_of_week) if s.day_of_week in ALL_DAYS else 99, s.start_time))
    return {
        "profile_id": profile_id,
        "total_micro_slots": len(slots),
        "slots": [
            {
                "session_id": s.session_id,
                "profile_id": s.profile_id,
                "batch_id": s.batch_id,
                "day_of_week": s.day_of_week,
                "subject_code": s.subject_code,
                "subject_label": SUBJECT_LABELS.get(s.subject_code, s.subject_code),
                "start_time": s.start_time,
                "end_time": s.end_time,
                "duration_mins": s.duration_mins,
                "is_volunteer_synced": s.is_volunteer_synced,
            }
            for s in slots
        ],
    }


# ---------------------------------------------------------
# 2. Non-Punitive Milestone Streak Endpoints
# ---------------------------------------------------------
@router.post("/streak/checkin", response_model=StreakResponse, summary="Record daily learning check-in")
def streak_checkin(request: StreakCheckinRequest, db: Session = Depends(get_db)):
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")
    act_date = _parse_date(request.activity_date)
    return checkin_activity(db, request.profile_id, activity_date=act_date, completed=request.completed)


@router.post("/streak/evaluate", response_model=StreakResponse, summary="Evaluate missed day with grace-freeze / soft decay")
def streak_evaluate(request: StreakCheckinRequest, db: Session = Depends(get_db)):
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")
    eval_date = _parse_date(request.activity_date)
    return evaluate_missed_day(db, request.profile_id, eval_date=eval_date)


@router.get("/streak/{profile_id}", summary="Get current habit streak & grace token status")
def get_streak(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    streak = get_or_init_streak(db, profile_id)
    return {
        "profile_id": profile_id,
        "current_streak": streak.current_streak,
        "max_streak": streak.max_streak,
        "grace_tokens_remaining": streak.grace_tokens_remaining,
        "milestone_badges": streak.get_badges(),
        "last_active_date": streak.last_active_date.isoformat() if streak.last_active_date else None,
    }


# ---------------------------------------------------------
# 3. Age- & Context-Aware Motivation Endpoint
# ---------------------------------------------------------
@router.get("/motivation/{profile_id}", summary="Get age- & context-matched motivational vignette and mini-practice cards")
def get_motivation(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    return get_personalized_motivation(db, profile_id)


# ---------------------------------------------------------
# 4. Attendance Roll-Call, Competencies & DRI Surveillance
# ---------------------------------------------------------
@router.post("/attendance/rollcall", summary="One-tap coordinator attendance roll-call (recalculates streak & DRI)")
def record_rollcall(request: AttendanceRollcallRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    session_date = _parse_date(request.session_date)

    # Upsert today's attendance record for clean one-tap toggling
    existing = (
        db.query(AttendanceLogModel)
        .filter(
            AttendanceLogModel.profile_id == request.profile_id,
            AttendanceLogModel.session_date == session_date,
        )
        .first()
    )
    if existing:
        existing.status = request.status
        existing.marked_by = request.marked_by
        existing.remarks = request.remarks or existing.remarks
        existing.timestamp = datetime.now(timezone.utc)
    else:
        db.add(
            AttendanceLogModel(
                attendance_id=str(uuid.uuid4()),
                profile_id=request.profile_id,
                marked_by=request.marked_by,
                session_date=session_date,
                status=request.status,
                remarks=request.remarks or "Field roll-call",
            )
        )
    db.commit()

    # Sync streak with attendance status
    if request.status == "PRESENT":
        streak_res = checkin_activity(db, request.profile_id, activity_date=session_date, completed=True)
    elif request.status == "ABSENT":
        streak_res = evaluate_missed_day(db, request.profile_id, eval_date=session_date)
    else:
        streak_res = get_streak(request.profile_id, db)

    dri_info = compute_learner_dri(db, profile)
    return {
        "profile_id": request.profile_id,
        "session_date": session_date.isoformat(),
        "status": request.status,
        "streak": streak_res,
        "dri": dri_info,
    }


@router.get("/attendance/{profile_id}", summary="Get attendance history for a learner")
def get_attendance_history(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    logs = (
        db.query(AttendanceLogModel)
        .filter(AttendanceLogModel.profile_id == profile_id)
        .order_by(AttendanceLogModel.session_date.desc())
        .limit(30)
        .all()
    )
    return {
        "profile_id": profile_id,
        "logs": [
            {
                "attendance_id": l.attendance_id,
                "session_date": l.session_date.isoformat(),
                "status": l.status,
                "marked_by": l.marked_by,
                "remarks": l.remarks,
            }
            for l in logs
        ],
    }


@router.post("/competencies/toggle", summary="Verify or unverify a functional literacy competency milestone")
def toggle_competency(request: CompetencyToggleRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    ensure_competencies_for_learner(db, request.profile_id)
    comp = (
        db.query(CompetencyMilestoneModel)
        .filter(
            CompetencyMilestoneModel.profile_id == request.profile_id,
            CompetencyMilestoneModel.milestone_id == request.milestone_id,
        )
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Competency milestone not found")

    comp.is_achieved = request.is_achieved
    comp.certified_by = request.certified_by if request.is_achieved else None
    comp.achieved_date = datetime.now(timezone.utc) if request.is_achieved else None
    db.commit()

    dri_info = compute_learner_dri(db, profile)
    return {
        "profile_id": request.profile_id,
        "milestone_id": comp.milestone_id,
        "competency_category": comp.competency_category,
        "is_achieved": comp.is_achieved,
        "dri": dri_info,
    }


@router.get("/competencies/{profile_id}", summary="List functional literacy competency milestones for a learner")
def get_competencies(profile_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    ensure_competencies_for_learner(db, profile_id)
    comps = (
        db.query(CompetencyMilestoneModel)
        .filter(CompetencyMilestoneModel.profile_id == profile_id)
        .all()
    )
    return {
        "profile_id": profile_id,
        "competencies": [
            {
                "milestone_id": c.milestone_id,
                "competency_category": c.competency_category,
                "is_achieved": c.is_achieved,
                "achieved_date": c.achieved_date.isoformat() if c.achieved_date else None,
            }
            for c in comps
        ],
    }


@router.get("/analytics/dri", summary="Compute Dropout Risk Index (DRI) across all learners")
def get_dri_analytics(db: Session = Depends(get_db)) -> Dict[str, Any]:
    results = compute_all_dri(db)
    alerts = [r for r in results if r["high_priority_alert"]]
    return {
        "total_learners": len(results),
        "high_priority_alerts_count": len(alerts),
        "threshold": 0.65,
        "learners": results,
    }


@router.post("/analytics/counseling", summary="Log a coordinator counseling follow-up for an at-risk learner")
def log_counseling(request: CounselingRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == request.profile_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Learner profile not found")

    dri_info = compute_learner_dri(db, profile)
    entry = CounselingLogModel(
        log_id=str(uuid.uuid4()),
        profile_id=request.profile_id,
        logged_by=request.logged_by,
        dri_score_at_log=dri_info["dri_score"],
        notes=request.notes,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return {
        "log_id": entry.log_id,
        "profile_id": entry.profile_id,
        "dri_score_at_log": entry.dri_score_at_log,
        "notes": entry.notes,
        "created_at": entry.created_at.isoformat(),
    }


@router.post("/learner/activity", summary="Log daily learner login, logout, slide view, or lesson completion")
def record_activity_endpoint(payload: Dict[str, Any], db: Session = Depends(get_db)) -> Dict[str, Any]:
    profile_id = str(payload.get("profile_id") or "").strip()
    if not profile_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="profile_id is required")
    entry = record_learner_activity(
        db,
        profile_id=profile_id,
        event_type=str(payload.get("event_type") or "heartbeat"),
        subject=payload.get("subject"),
        lesson_id=payload.get("lesson_id"),
        lesson_title=payload.get("lesson_title"),
        slides_done=payload.get("slides_done"),
        score=payload.get("score"),
        total_questions=payload.get("total_questions"),
    )
    return {"status": "ok", "today_activity": entry}


@router.get("/reports/export.csv", summary="Export NGO / ULLAS cohort progress summary as CSV")
def export_csv_report(db: Session = Depends(get_db)) -> Response:
    results = compute_all_dri(db)
    today = date.today()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Profile ID",
            "Learner Name",
            "Age",
            "Age Cohort",
            "Language",
            "Life Context",
            "Today Attendance",
            "Current Streak (Days)",
            "Grace Tokens Remaining",
            "Milestones Achieved",
            "Milestones Expected",
            "Attendance Ratio",
            "Consecutive Absences",
            "DRI Score",
            "High Priority Alert (>=0.65)",
            "Last Login Today",
            "Last Logout / Active Today",
            "Minutes Learned Today",
            "Total Minutes Learned",
            "Lessons Completed Today",
            "Total Lessons Completed",
            "Quiz Accuracy (%)",
            "Topics Learned Today",
            "All Topics Learned",
            "Verified Competencies",
            "Last Counseling",
        ]
    )
    for r in results:
        comp = r["components"]
        p = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == r["profile_id"]).first()
        prog = summarize_learner_progress(db, p) if p else {}
        today_att = (
            db.query(AttendanceLogModel)
            .filter(AttendanceLogModel.profile_id == r["profile_id"], AttendanceLogModel.session_date == today)
            .first()
        )
        comps = (
            db.query(CompetencyMilestoneModel)
            .filter(CompetencyMilestoneModel.profile_id == r["profile_id"], CompetencyMilestoneModel.is_achieved == True)
            .all()
        )
        verified_badges = "; ".join(c.competency_category for c in comps)
        writer.writerow(
            [
                r["profile_id"],
                r["name"],
                r["age"],
                r["age_cohort"],
                r["primary_language"],
                r["life_context"],
                today_att.status if today_att else "UNMARKED",
                comp["current_streak"],
                comp["grace_tokens_remaining"],
                comp["milestones_achieved"],
                comp["milestones_expected"],
                comp["attendance_ratio"],
                comp["consecutive_unexcused_absences"],
                r["dri_score"],
                "YES" if r["high_priority_alert"] else "NO",
                prog.get("today_login_time", ""),
                prog.get("today_logout_time", ""),
                prog.get("today_duration_mins", 0),
                prog.get("total_duration_mins", 0),
                prog.get("today_lessons_completed", 0),
                prog.get("total_lessons_completed", 0),
                prog.get("avg_quiz_accuracy_pct", 0),
                "; ".join(prog.get("today_topics_learned") or []),
                " | ".join(prog.get("all_topics_summary") or []),
                verified_badges,
                r["last_counseling_at"] or "",
            ]
        )

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="ullas_adult_literacy_report.csv"'
        },
    )
