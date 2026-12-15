"""Idempotent demo data seeder for Bengaluru rural/peri-urban community literacy centers."""

from datetime import date, datetime, timedelta, timezone
import json
import uuid
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel
from app.models_tracker import (
    AttendanceLogModel,
    CompetencyMilestoneModel,
    MotivationTemplateModel,
    StreakLogModel,
    UserModel,
)
from app.services.past_gen import generate_and_persist_timetable

STANDARD_COMPETENCIES = [
    ("MIL_SIGN", "Signature Writing"),
    ("MIL_DIAL", "Phone Dialing"),
    ("MIL_CURR", "Currency Counting"),
    ("MIL_BUS", "Bus Route Reading"),
]


def ensure_competencies_for_learner(db: Session, profile_id: str, achieved_ids: list[str] | None = None) -> None:
    """Creates the 4 standard competency milestones for a learner if missing."""
    existing = (
        db.query(CompetencyMilestoneModel)
        .filter(CompetencyMilestoneModel.profile_id == profile_id)
        .count()
    )
    if existing > 0:
        return

    achieved_set = set(achieved_ids or [])
    now = datetime.now(timezone.utc)
    for mil_id, category in STANDARD_COMPETENCIES:
        done = mil_id in achieved_set
        db.add(
            CompetencyMilestoneModel(
                progress_id=str(uuid.uuid4()),
                profile_id=profile_id,
                certified_by="VOL_BLR_01" if done else None,
                milestone_id=mil_id,
                competency_category=category,
                is_achieved=done,
                achieved_date=now if done else None,
            )
        )
    db.commit()


def seed_demo_data(db: Session) -> None:
    """Seeds realistic Bengaluru community center learners, attendance, streaks, and motivation templates."""
    # Seed Users if empty
    if db.query(UserModel).count() == 0:
        users = [
            UserModel(
                user_id="VOL_BLR_01",
                phone_number="+919845011111",
                role="VOLUNTEER",
                preferred_language="kn",
                full_name="Prerak Ananya Rao",
                batch_id="BLR_RURAL_B1",
            ),
            UserModel(
                user_id="COORD_BLR_01",
                phone_number="+919845022222",
                role="ADMIN",
                preferred_language="en",
                full_name="Coordinator Mahesh Kumar",
                batch_id="BLR_RURAL_B1",
            ),
        ]
        db.add_all(users)
        db.commit()

    # Seed Motivation Templates if empty
    if db.query(MotivationTemplateModel).count() == 0:
        templates = [
            MotivationTemplateModel(
                template_id="MOT_56_FAMILY_KN",
                age_cohort="56+",
                context_tag="FAMILY",
                language="kn",
                title="ಮೊಮ್ಮಕ್ಕಳಿಗೆ ಫೋನ್ ಮಾಡಿ",
                prompt_text="ಅಜ್ಜಿ, ಈ ಅಂಕೆಗಳನ್ನು ಕಲಿತರೆ ನಿಮ್ಮ ಮೊಮ್ಮಗನ ಫೋನ್ ನಂಬರ್ ಅನ್ನು ನೀವೇ ಡಯಲ್ ಮಾಡಬಹುದು ಮತ್ತು ಬಸ್ ನಂಬರ್ ಓದಬಹುದು!",
                practice_type="PHONE_DIAL",
            ),
            MotivationTemplateModel(
                template_id="MOT_56_FAMILY_EN",
                age_cohort="56+",
                context_tag="FAMILY",
                language="en",
                title="Dial Family Numbers Independently",
                prompt_text="Grandmother, learning these numbers allows you to dial your grandson's phone independently, check bus route numbers, and verify medicine dosages!",
                practice_type="PHONE_DIAL",
            ),
            MotivationTemplateModel(
                template_id="MOT_36_MARKET_KN",
                age_cohort="36-55",
                context_tag="MARKET",
                language="kn",
                title="ಮಾರುಕಟ್ಟೆ ಹಣ ಎಣಿಕೆ",
                prompt_text="₹50, ₹100, ₹500 ನೋಟುಗಳನ್ನು ಸರಿಯಾಗಿ ಎಣಿಸಲು ಕಲಿಯಿರಿ, ವ್ಯಾಪಾರದಲ್ಲಿ ಮೋಸವಾಗದಂತೆ ತಡೆಯಿರಿ.",
                practice_type="CURRENCY_COUNT",
            ),
            MotivationTemplateModel(
                template_id="MOT_36_MARKET_HI",
                age_cohort="36-55",
                context_tag="MARKET",
                language="hi",
                title="बाज़ार के पैसे गिनना",
                prompt_text="₹50, ₹100 और ₹500 के नोट सही से गिनना सीखें ताकि बाज़ार के लेन-देन में कोई गलती न हो।",
                practice_type="CURRENCY_COUNT",
            ),
            MotivationTemplateModel(
                template_id="MOT_18_WORK_TA",
                age_cohort="18-35",
                context_tag="WORK",
                language="ta",
                title="பாதுகாப்பான UPI மற்றும் கையொப்பம்",
                prompt_text="ஸ்மார்ட்போன் வழிசெலுத்தல், பாதுகாப்பான UPI கட்டணம் மற்றும் வங்கிப் படிவங்களில் கையொப்பமிடக் கற்றுக்கொள்ளுங்கள்.",
                practice_type="UPI_SAFETY",
            ),
        ]
        db.add_all(templates)
        db.commit()

    # Seed Demo Learners idempotently
    if db.query(LearnerProfileModel).filter(LearnerProfileModel.id == "demo-lakshmiamma").first():
        return

    today = date.today()
    demo_learners = [
        {
            "id": "demo-lakshmiamma",
            "name": "Lakshmiamma",
            "age": 62,
            "age_cohort": "56+",
            "lang": "kn",
            "context": "FAMILY",
            "tracks": ["READING_WRITING", "NUMERACY"],
            "hours": 4,
            "slot": "MORNING",
            "streak": 14,
            "max_streak": 14,
            "grace": 2,
            "badges": [7, 14],
            "achieved": ["MIL_DIAL", "MIL_BUS"],
            "attendance": ["PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT"],
        },
        {
            "id": "demo-ramesh-gowda",
            "name": "Ramesh Gowda",
            "age": 44,
            "age_cohort": "36-55",
            "lang": "kn",
            "context": "MARKET",
            "tracks": ["NUMERACY", "READING_WRITING"],
            "hours": 6,
            "slot": "EVENING",
            "streak": 0,
            "max_streak": 4,
            "grace": 0,
            "badges": [],
            "achieved": [],
            # 3+ consecutive unexcused absences => DRI >= 0.65 High-Priority Alert
            "attendance": ["ABSENT", "ABSENT", "ABSENT", "ABSENT", "PRESENT"],
        },
        {
            "id": "demo-kavitha-devi",
            "name": "Kavitha Devi",
            "age": 39,
            "age_cohort": "36-55",
            "lang": "hi",
            "context": "WORK",
            "tracks": ["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"],
            "hours": 6,
            "slot": "AFTERNOON",
            "streak": 7,
            "max_streak": 7,
            "grace": 1,
            "badges": [7],
            "achieved": ["MIL_SIGN", "MIL_CURR"],
            "attendance": ["PRESENT", "EXCUSED", "PRESENT", "PRESENT", "PRESENT"],
        },
        {
            "id": "demo-arjun-m",
            "name": "Arjun M",
            "age": 24,
            "age_cohort": "18-35",
            "lang": "ta",
            "context": "WORK",
            "tracks": ["DIGITAL_PHONE", "READING_WRITING"],
            "hours": 5,
            "slot": "EVENING",
            "streak": 5,
            "max_streak": 6,
            "grace": 2,
            "badges": [],
            "achieved": ["MIL_SIGN", "MIL_DIAL", "MIL_CURR"],
            "attendance": ["PRESENT", "PRESENT", "PRESENT", "ABSENT", "PRESENT"],
        },
        {
            "id": "demo-savitri-bai",
            "name": "Savitri Bai",
            "age": 58,
            "age_cohort": "56+",
            "lang": "kn",
            "context": "HEALTH",
            "tracks": ["NUMERACY", "READING_WRITING"],
            "hours": 3,
            "slot": "MORNING",
            "streak": 1,
            "max_streak": 3,
            "grace": 0,
            "badges": [],
            "achieved": [],
            "attendance": ["ABSENT", "ABSENT", "ABSENT", "PRESENT", "ABSENT"],
        },
    ]

    for item in demo_learners:
        if db.query(LearnerProfileModel).filter(LearnerProfileModel.id == item["id"]).first():
            continue

        profile = LearnerProfileModel(
            id=item["id"],
            session_id=f"seed-session-{item['id']}",
            name=item["name"],
            age=item["age"],
            age_cohort=item["age_cohort"],
            primary_language=item["lang"],
            life_context=item["context"],
            baseline_literacy=json.dumps({"can_sign": bool(item["achieved"]), "schooling_level": "minimal"}),
            target_tracks=json.dumps(item["tracks"]),
            weekly_available_hours=item["hours"],
            preferred_slot=item["slot"],
            day_1_streak_active=True,
        )
        db.add(profile)
        db.commit()

        # Streak
        db.add(
            StreakLogModel(
                streak_id=str(uuid.uuid4()),
                profile_id=item["id"],
                current_streak=item["streak"],
                max_streak=item["max_streak"],
                last_active_date=today - timedelta(days=1 if item["streak"] > 0 else 4),
                grace_tokens_remaining=item["grace"],
                window_start_date=today - timedelta(days=5),
                milestone_badges=json.dumps(item["badges"]),
            )
        )
        db.commit()

        # Competencies
        ensure_competencies_for_learner(db, item["id"], achieved_ids=item["achieved"])

        # Attendance (newest first in list -> assign dates descending)
        for offset, status in enumerate(item["attendance"]):
            db.add(
                AttendanceLogModel(
                    attendance_id=str(uuid.uuid4()),
                    profile_id=item["id"],
                    marked_by="VOL_BLR_01",
                    session_date=today - timedelta(days=offset + 1),
                    status=status,
                    remarks="Seeded Kengeri Community Center roll-call",
                )
            )
        db.commit()

        # PAST-Gen Timetable
        generate_and_persist_timetable(
            db=db,
            profile_id=item["id"],
            selected_tracks=item["tracks"],
            weekly_hours=item["hours"],
            preferred_slot=item["slot"],
            batch_id="BLR_RURAL_B1",
        )

    # Always ensure seeded Learner account for Shreeja Kore exists with working password
    import hashlib
    shreeja_hash = hashlib.sha256(b"fluent_salt::qwerty").hexdigest()
    shreeja = db.query(LearnerProfileModel).filter(LearnerProfileModel.email == "shreejakore@gmail.com").first()
    if not shreeja:
        shreeja = LearnerProfileModel(
            id="demo-shreeja-kore",
            session_id="sess-shreeja-kore",
            name="Shreeja Kore",
            email="shreejakore@gmail.com",
            password_hash=shreeja_hash,
            age=22,
            age_cohort="18-35",
            primary_language="en",
            life_context="WORK",
            baseline_literacy="{}",
            target_tracks=json.dumps(["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"]),
            weekly_available_hours=5,
            preferred_slot="EVENING",
            day_1_streak_active=True,
            onboarding_completed=False,
        )
        db.add(shreeja)
        db.commit()
    else:
        shreeja.password_hash = shreeja_hash
        db.commit()
