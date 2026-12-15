from datetime import datetime, date
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models import LearnerProfileModel
from app.models_adaptive import LearnerAdaptiveStateModel


def record_learner_activity(
    db: Session,
    profile_id: str,
    event_type: str = "heartbeat",
    subject: Optional[str] = None,
    lesson_id: Optional[str] = None,
    lesson_title: Optional[str] = None,
    slides_done: Optional[int] = None,
    score: Optional[int] = None,
    total_questions: Optional[int] = None,
) -> Dict[str, Any]:
    """Records daily login/logout timestamps, duration, lessons completed, and topics learned."""
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        return {}

    now = datetime.now()
    today_key = date.today().isoformat()
    time_str = now.strftime("%I:%M %p").lstrip("0")

    log = profile.get_daily_log()
    day_entry: Dict[str, Any] = log.get(today_key) or {
        "date": today_key,
        "login_time": time_str,
        "login_iso": now.isoformat(),
        "logout_time": None,
        "last_active_time": time_str,
        "duration_mins": 0,
        "lessons_completed": 0,
        "slides_viewed": 0,
        "quiz_scores": [],
        "topics_learned": [],
    }

    if event_type == "login":
        if not day_entry.get("login_time"):
            day_entry["login_time"] = time_str
            day_entry["login_iso"] = now.isoformat()
        day_entry["last_active_time"] = time_str
    elif event_type == "logout":
        day_entry["logout_time"] = time_str
        day_entry["last_active_time"] = time_str
    else:
        if not day_entry.get("login_time"):
            day_entry["login_time"] = time_str
            day_entry["login_iso"] = now.isoformat()
        day_entry["last_active_time"] = time_str

    # Compute elapsed session duration since first login today
    try:
        started = datetime.fromisoformat(day_entry.get("login_iso") or now.isoformat())
        mins = max(1, int((now - started).total_seconds() // 60))
        day_entry["duration_mins"] = max(int(day_entry.get("duration_mins") or 0), mins)
    except Exception:
        day_entry["duration_mins"] = max(1, int(day_entry.get("duration_mins") or 1))

    if event_type == "slide_viewed":
        day_entry["slides_viewed"] = max(int(day_entry.get("slides_viewed") or 0), int(slides_done or 1))
        if lesson_title and lesson_title not in [t.get("title") for t in day_entry.get("topics_learned", [])]:
            topics = list(day_entry.get("topics_learned") or [])
            topics.append({
                "subject": subject or "GENERAL",
                "lesson_id": lesson_id or "",
                "title": lesson_title,
                "slides_done": slides_done or 1,
                "status": "In Progress",
                "logged_at": time_str,
            })
            day_entry["topics_learned"] = topics

    if event_type == "lesson_completed":
        day_entry["lessons_completed"] = int(day_entry.get("lessons_completed") or 0) + 1
        pct = round((score / total_questions) * 100) if total_questions else 100
        scores = list(day_entry.get("quiz_scores") or [])
        scores.append({
            "lesson_id": lesson_id or "",
            "title": lesson_title or lesson_id or "Lesson",
            "score": score or 0,
            "total": total_questions or 5,
            "accuracy_pct": pct,
        })
        day_entry["quiz_scores"] = scores

        topics = list(day_entry.get("topics_learned") or [])
        existing = next((t for t in topics if t.get("lesson_id") == lesson_id and lesson_id), None)
        entry_topic = {
            "subject": subject or "GENERAL",
            "lesson_id": lesson_id or "",
            "title": lesson_title or lesson_id or "Lesson",
            "slides_done": slides_done or 4,
            "quiz_score": f"{score or 0}/{total_questions or 5} ({pct}%)",
            "status": "Completed",
            "logged_at": time_str,
        }
        if existing:
            existing.update(entry_topic)
        else:
            topics.append(entry_topic)
        day_entry["topics_learned"] = topics

    log[today_key] = day_entry
    profile.set_daily_log(log)
    db.commit()
    return day_entry


def summarize_learner_progress(db: Session, profile: LearnerProfileModel) -> Dict[str, Any]:
    """Builds a live progress summary from daily_activity_log + adaptive states for Volunteer & CSV sync."""
    today_key = date.today().isoformat()
    daily_log = profile.get_daily_log()
    today_entry = daily_log.get(today_key) or {}

    states = (
        db.query(LearnerAdaptiveStateModel)
        .filter(LearnerAdaptiveStateModel.profile_id == profile.id)
        .all()
    )
    all_completed_ids = []
    for st in states:
        all_completed_ids.extend(st.get_completed_lessons())

    all_topics = []
    all_quizzes = []
    total_mins = 0
    for d_key in sorted(daily_log.keys(), reverse=True):
        d = daily_log[d_key]
        total_mins += int(d.get("duration_mins") or 0)
        for t in d.get("topics_learned") or []:
            all_topics.append(f"{d_key}: {t.get('title')}")
        for q in d.get("quiz_scores") or []:
            all_quizzes.append(q.get("accuracy_pct", 0))

    avg_quiz = round(sum(all_quizzes) / len(all_quizzes)) if all_quizzes else 0

    return {
        "today_login_time": today_entry.get("login_time") or "Not logged in today",
        "today_logout_time": today_entry.get("logout_time") or today_entry.get("last_active_time") or "—",
        "today_duration_mins": int(today_entry.get("duration_mins") or 0),
        "today_lessons_completed": int(today_entry.get("lessons_completed") or 0),
        "today_topics_learned": [t.get("title") for t in (today_entry.get("topics_learned") or [])],
        "total_lessons_completed": len(set(all_completed_ids)),
        "total_duration_mins": total_mins,
        "avg_quiz_accuracy_pct": avg_quiz,
        "all_topics_summary": all_topics,
        "daily_activity_log": daily_log,
    }
