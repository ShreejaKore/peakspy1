"""PAST-Gen Personalized Adaptive Micro-Timetable Solver (Section 5.4.1)."""

import math
from typing import Dict, List, Optional, Tuple
import uuid
from sqlalchemy.orm import Session

from app.models_tracker import TimetableSlotModel

BASE_WEIGHTS: Dict[str, float] = {
    "READING_WRITING": 0.40,  # S_lit
    "NUMERACY": 0.35,         # S_num
    "DIGITAL_PHONE": 0.25,    # S_dig
}

SUBJECT_LABELS: Dict[str, str] = {
    "READING_WRITING": "Basic Script & Signature Writing",
    "NUMERACY": "Everyday Numeracy & Currency",
    "DIGITAL_PHONE": "Digital & Phone Literacy",
}

ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

# Volunteer batch shifts V_batch(t) for community center alignment
VOLUNTEER_SHIFTS: Dict[str, Dict[str, List[Tuple[str, str]]]] = {
    "MORNING": {
        "Mon": [("07:00", "07:45"), ("07:45", "08:30")],
        "Wed": [("07:00", "07:45"), ("07:45", "08:30")],
        "Fri": [("07:00", "07:45"), ("07:45", "08:30")],
        "Sat": [("07:00", "07:45"), ("07:45", "08:30")],
    },
    "AFTERNOON": {
        "Tue": [("14:00", "14:45"), ("14:45", "15:30")],
        "Thu": [("14:00", "14:45"), ("14:45", "15:30")],
        "Sat": [("14:00", "14:45"), ("14:45", "15:30")],
    },
    "EVENING": {
        "Mon": [("18:00", "18:45"), ("18:45", "19:30")],
        "Tue": [("18:00", "18:45"), ("18:45", "19:30")],
        "Thu": [("18:00", "18:45"), ("18:45", "19:30")],
        "Fri": [("18:00", "18:45"), ("18:45", "19:30")],
        "Sat": [("18:00", "18:45"), ("18:45", "19:30")],
    },
}

DEFAULT_SLOT_TIMES: Dict[str, List[Tuple[str, str]]] = {
    "MORNING": [("07:00", "07:45"), ("07:45", "08:30")],
    "AFTERNOON": [("14:00", "14:45"), ("14:45", "15:30")],
    "EVENING": [("18:00", "18:45"), ("18:45", "19:30")],
}


def compute_normalized_weights(selected_tracks: List[str]) -> Dict[str, float]:
    """Computes w_norm(s) = w(s) / sum(w(s')) for s' in S_sel."""
    valid = [t for t in selected_tracks if t in BASE_WEIGHTS]
    if not valid:
        valid = ["READING_WRITING", "NUMERACY"]
    total_w = sum(BASE_WEIGHTS[t] for t in valid)
    return {t: round(BASE_WEIGHTS[t] / total_w, 4) for t in valid}


def compute_subject_quotas(n_slots: int, norm_weights: Dict[str, float]) -> Dict[str, int]:
    """Computes Q(s) = max(1, round(N_slots * w_norm(s))) constrained to sum(Q(s)) == N_slots."""
    tracks = list(norm_weights.keys())
    if n_slots <= 0:
        return {t: 0 for t in tracks}

    quotas = {t: max(1, round(n_slots * norm_weights[t])) for t in tracks}

    # Adjust quotas so total equals n_slots exactly
    while sum(quotas.values()) > n_slots:
        # Reduce the track with the largest quota (> 1 if possible)
        candidates = [t for t in tracks if quotas[t] > 1] or tracks
        target = max(candidates, key=lambda t: (quotas[t], -norm_weights[t]))
        quotas[target] -= 1

    while sum(quotas.values()) < n_slots:
        # Increment the track with highest weight deficit
        target = max(tracks, key=lambda t: (n_slots * norm_weights[t]) - quotas[t])
        quotas[target] += 1

    return quotas


def _interleave_subjects(quotas: Dict[str, int]) -> List[str]:
    """Produces an interleaved sequence of subjects so consecutive slots differ whenever possible."""
    remaining = dict(quotas)
    sequence: List[str] = []
    last_subject: Optional[str] = None

    total = sum(remaining.values())
    for _ in range(total):
        available = [s for s, cnt in remaining.items() if cnt > 0]
        if not available:
            break
        non_repeating = [s for s in available if s != last_subject]
        pool = non_repeating if non_repeating else available
        chosen = max(pool, key=lambda s: remaining[s])
        sequence.append(chosen)
        remaining[chosen] -= 1
        last_subject = chosen

    return sequence


def generate_and_persist_timetable(
    db: Session,
    profile_id: str,
    selected_tracks: List[str],
    weekly_hours: int,
    preferred_slot: str = "EVENING",
    available_days: Optional[List[str]] = None,
    batch_id: str = "BLR_RURAL_B1",
) -> Dict:
    """Runs PAST-Gen solver, persists TimetableSlotModel rows, and returns structured schedule."""
    h_total = max(2, min(14, int(weekly_hours)))
    slot_pref = preferred_slot.upper() if preferred_slot else "EVENING"
    if slot_pref not in DEFAULT_SLOT_TIMES:
        slot_pref = "EVENING"

    days = [d for d in (available_days or ALL_DAYS) if d in ALL_DAYS]
    if not days:
        days = ALL_DAYS

    # Max capacity is 2 sessions/day * len(days)
    n_slots = min(math.floor(h_total / 0.75), len(days) * 2)
    n_slots = max(1, n_slots)

    norm_weights = compute_normalized_weights(selected_tracks)
    quotas = compute_subject_quotas(n_slots, norm_weights)
    ordered_subjects = _interleave_subjects(quotas)

    # Clear previous timetable for this learner
    db.query(TimetableSlotModel).filter(TimetableSlotModel.profile_id == profile_id).delete()

    # Distribute across days with max 2 sessions/day, prioritizing volunteer-synced days first
    vol_shifts = VOLUNTEER_SHIFTS.get(slot_pref, {})
    sorted_days = sorted(days, key=lambda d: (0 if d in vol_shifts else 1, ALL_DAYS.index(d)))

    day_counts: Dict[str, int] = {d: 0 for d in days}
    created_slots: List[TimetableSlotModel] = []

    # Round-robin pass 1 (1 session per day), then pass 2 (2nd session per day)
    day_cycle: List[str] = []
    for pass_idx in range(2):
        for d in sorted_days:
            if len(day_cycle) < len(ordered_subjects):
                day_cycle.append(d)

    for idx, subject_code in enumerate(ordered_subjects):
        day = day_cycle[idx]
        slot_idx_in_day = day_counts[day]
        day_counts[day] += 1

        times_for_pref = DEFAULT_SLOT_TIMES[slot_pref]
        start_time, end_time = times_for_pref[min(slot_idx_in_day, len(times_for_pref) - 1)]
        is_synced = day in vol_shifts and any(
            st == start_time for st, _ in vol_shifts[day]
        )

        slot_row = TimetableSlotModel(
            session_id=str(uuid.uuid4()),
            profile_id=profile_id,
            batch_id=batch_id,
            day_of_week=day,
            subject_code=subject_code,
            start_time=start_time,
            end_time=end_time,
            duration_mins=45,
            is_volunteer_synced=is_synced,
        )
        db.add(slot_row)
        created_slots.append(slot_row)

    db.commit()

    # Sort output chronologically by day of week and start time
    created_slots.sort(key=lambda s: (ALL_DAYS.index(s.day_of_week), s.start_time))

    return {
        "profile_id": profile_id,
        "total_weekly_hours": h_total,
        "total_micro_slots": n_slots,
        "normalized_weights": norm_weights,
        "subject_quotas": quotas,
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
            for s in created_slots
        ],
    }
