"""Non-Punitive Milestone Streak Evaluation & Habit Formation Engine (Section 5.4.2)."""

from datetime import date, timedelta
from typing import Any, Dict, List, Optional
import uuid
from sqlalchemy.orm import Session

from app.models_tracker import StreakLogModel

MILESTONE_THRESHOLDS = [7, 14, 21]
MAX_GRACE_TOKENS = 2
ROLLING_WINDOW_DAYS = 14


def get_or_init_streak(db: Session, profile_id: str, today: Optional[date] = None) -> StreakLogModel:
    """Fetches or initializes Day 1 streak record for a learner."""
    today = today or date.today()
    streak = db.query(StreakLogModel).filter(StreakLogModel.profile_id == profile_id).first()
    if streak:
        return streak

    streak = StreakLogModel(
        streak_id=str(uuid.uuid4()),
        profile_id=profile_id,
        current_streak=1,
        max_streak=1,
        last_active_date=today,
        grace_tokens_remaining=MAX_GRACE_TOKENS,
        window_start_date=today,
        milestone_badges="[]",
    )
    db.add(streak)
    db.commit()
    db.refresh(streak)
    return streak


def _replenish_grace_window_if_needed(streak: StreakLogModel, current_day: date) -> None:
    """Replenishes 2 grace freeze tokens every 14-day rolling window."""
    if not streak.window_start_date:
        streak.window_start_date = current_day
        streak.grace_tokens_remaining = MAX_GRACE_TOKENS
        return

    days_elapsed = (current_day - streak.window_start_date).days
    if days_elapsed >= ROLLING_WINDOW_DAYS:
        streak.window_start_date = current_day
        streak.grace_tokens_remaining = MAX_GRACE_TOKENS


def evaluate_missed_day(db: Session, profile_id: str, eval_date: Optional[date] = None) -> Dict[str, Any]:
    """Applies non-punitive recovery logic for an inactive day (I_t = 0):
    - If G_t > 0: S_t = S_{t-1} and G_t = G_{t-1} - 1 (Streak paused without penalty)
    - If G_t == 0: S_t = max(0, S_{t-1} - 1) (Soft single-day decay rather than full zero reset)
    """
    eval_date = eval_date or date.today()
    streak = get_or_init_streak(db, profile_id, today=eval_date)
    _replenish_grace_window_if_needed(streak, eval_date)

    if streak.grace_tokens_remaining > 0:
        streak.grace_tokens_remaining -= 1
        recovery_action = "grace_freeze_used"
        message = (
            f"Grace Freeze Token used! Your {streak.current_streak}-day streak is safely paused "
            f"({streak.grace_tokens_remaining} token remaining)."
        )
    else:
        streak.current_streak = max(0, streak.current_streak - 1)
        recovery_action = "soft_decay"
        message = (
            f"No grace tokens left. Gentle 1-day adjustment applied: streak is now "
            f"{streak.current_streak} days (never reset to zero!)."
        )

    db.commit()
    db.refresh(streak)
    return {
        "profile_id": profile_id,
        "current_streak": streak.current_streak,
        "max_streak": streak.max_streak,
        "grace_tokens_remaining": streak.grace_tokens_remaining,
        "milestone_badges": streak.get_badges(),
        "newly_unlocked_milestone": None,
        "recovery_action": recovery_action,
        "message": message,
    }


def checkin_activity(
    db: Session,
    profile_id: str,
    activity_date: Optional[date] = None,
    completed: bool = True,
) -> Dict[str, Any]:
    """Records daily learning check-in or evaluates a missed day, awarding 7/14/21+ badges."""
    activity_date = activity_date or date.today()
    if not completed:
        return evaluate_missed_day(db, profile_id, eval_date=activity_date)

    streak = get_or_init_streak(db, profile_id, today=activity_date)
    _replenish_grace_window_if_needed(streak, activity_date)

    if streak.last_active_date == activity_date:
        return {
            "profile_id": profile_id,
            "current_streak": streak.current_streak,
            "max_streak": streak.max_streak,
            "grace_tokens_remaining": streak.grace_tokens_remaining,
            "milestone_badges": streak.get_badges(),
            "newly_unlocked_milestone": None,
            "recovery_action": "already_checked_in",
            "message": f"Already checked in today! Current streak: {streak.current_streak} days.",
        }

    # Check gap since last active date
    recovery_action = "active"
    if streak.last_active_date is not None:
        gap_days = (activity_date - streak.last_active_date).days
        if gap_days > 1:
            missed_days = gap_days - 1
            for _ in range(missed_days):
                if streak.grace_tokens_remaining > 0:
                    streak.grace_tokens_remaining -= 1
                    recovery_action = "grace_freeze_used"
                else:
                    streak.current_streak = max(0, streak.current_streak - 1)
                    recovery_action = "soft_decay"

    # Increment for today's completed activity: S_{t+1} = S_t + 1
    streak.current_streak += 1
    streak.max_streak = max(streak.max_streak, streak.current_streak)
    streak.last_active_date = activity_date

    # Check 7, 14, 21+ milestone thresholds
    badges = streak.get_badges()
    newly_unlocked: Optional[int] = None
    for threshold in MILESTONE_THRESHOLDS:
        if streak.current_streak >= threshold and threshold not in badges:
            badges.append(threshold)
            newly_unlocked = threshold

    if newly_unlocked:
        streak.set_badges(badges)

    db.commit()
    db.refresh(streak)

    if newly_unlocked:
        msg = f"Congratulations! You reached the {newly_unlocked}-Day Learning Milestone!"
    else:
        msg = f"Great job! Day {streak.current_streak} streak active."

    return {
        "profile_id": profile_id,
        "current_streak": streak.current_streak,
        "max_streak": streak.max_streak,
        "grace_tokens_remaining": streak.grace_tokens_remaining,
        "milestone_badges": streak.get_badges(),
        "newly_unlocked_milestone": newly_unlocked,
        "recovery_action": recovery_action,
        "message": msg,
    }
