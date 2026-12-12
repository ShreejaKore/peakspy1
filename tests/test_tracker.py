"""Tests for PAST-Gen Timetable Solver, Non-Punitive Streak Engine, Motivation Engine, and DRI Surveillance."""

from datetime import date, timedelta
from fastapi.testclient import TestClient

from app.main import app
from app.services.past_gen import compute_normalized_weights, compute_subject_quotas

client = TestClient(app)


def test_past_gen_math_normalization_and_quotas():
    weights = compute_normalized_weights(["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"])
    assert abs(sum(weights.values()) - 1.0) < 1e-3
    assert weights["READING_WRITING"] == 0.40
    assert weights["NUMERACY"] == 0.35
    assert weights["DIGITAL_PHONE"] == 0.25

    quotas = compute_subject_quotas(8, weights)
    assert sum(quotas.values()) == 8
    assert all(q >= 1 for q in quotas.values())


def test_seeded_learners_and_dri_alerts():
    with TestClient(app) as c:
        res = c.get("/api/analytics/dri")
        assert res.status_code == 200
        data = res.json()
        assert data["total_learners"] >= 5
        assert data["high_priority_alerts_count"] >= 2
        high_risk_names = [l["name"] for l in data["learners"] if l["high_priority_alert"]]
        assert "Ramesh Gowda" in high_risk_names
        assert "Savitri Bai" in high_risk_names


def test_end_to_end_onboarding_to_timetable_streak_and_rollcall():
    with TestClient(app) as c:
        # 1. Start Voice Onboarding (Welcome -> Language -> Name)
        r0 = c.post("/api/mascot/onboarding/step", json={"language": "kn"})
        assert r0.status_code == 200
        sid = r0.json()["session_id"]

        r1 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "confirm_choice": "lang_kn"})
        assert r1.status_code == 200
        assert r1.json()["state"] == "STATE_NAME"

        # 2. Name -> Confirm Yes -> Age & Work -> Confirm Yes -> Baseline
        r2 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "transcript": "Meena"})
        assert r2.status_code == 200
        r3 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "confirm_choice": "yes"})
        assert r3.status_code == 200
        assert r3.json()["state"] == "STATE_AGE_WORK"
        r4 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "transcript": "I am 59, homemaker"})
        assert r4.status_code == 200
        r4b = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "confirm_choice": "yes"})
        assert r4b.status_code == 200
        assert r4b.json()["state"] == "STATE_BASELINE"
        r5 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "confirm_choice": "baseline_sign_no"})
        assert r5.status_code == 200
        assert r5.json()["state"] == "STATE_TRACKS_HOURS"

        # 3. Complete tracks & hours -> creates LearnerProfileModel
        r6 = c.post("/api/mascot/onboarding/step", json={"session_id": sid, "language": "kn", "confirm_choice": "track_all", "transcript": "6 hours"})
        assert r6.status_code == 200
        profile_id = r6.json()["parsed_entities"]["profile_id"]

        # 4. Finalize onboarding -> generates PAST-Gen timetable & Day 1 streak
        r7 = c.post("/api/learners/complete-onboarding", json={
            "profile_id": profile_id,
            "selected_tracks": ["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"],
            "weekly_hours": 6,
            "preferred_slot": "MORNING",
        })
        assert r7.status_code == 200
        tt = r7.json()["timetable"]
        assert tt["total_micro_slots"] == 8  # floor(6 / 0.75) = 8
        assert len(tt["slots"]) == 8
        assert r7.json()["streak"]["current_streak"] == 1
        assert r7.json()["streak"]["grace_tokens_remaining"] == 2

        # 5. Non-punitive missed day evaluation consumes grace token instead of resetting streak
        r8 = c.post("/api/streak/evaluate", json={"profile_id": profile_id, "completed": False})
        assert r8.status_code == 200
        assert r8.json()["recovery_action"] == "grace_freeze_used"
        assert r8.json()["current_streak"] == 1
        assert r8.json()["grace_tokens_remaining"] == 1

        # 6. Motivation endpoint returns 56+ senior phone dialing / bus route cards
        r9 = c.get(f"/api/motivation/{profile_id}")
        assert r9.status_code == 200
        assert r9.json()["age_cohort"] == "56+"
        assert len(r9.json()["practice_cards"]) >= 2

        # 7. Coordinator roll-call & CSV export
        r10 = c.post("/api/attendance/rollcall", json={"profile_id": profile_id, "status": "PRESENT"})
        assert r10.status_code == 200
        r11 = c.get("/api/reports/export.csv")
        assert r11.status_code == 200
        assert "Profile ID,Learner Name" in r11.text
