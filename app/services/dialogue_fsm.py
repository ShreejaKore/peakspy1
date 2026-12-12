"""Deterministic 4-Step Onboarding and Contextual Help State Machine.

Manages conversational state progression across:
- STATE_WELCOME
- STATE_NAME
- STATE_AGE_WORK
- STATE_BASELINE
- STATE_TRACKS_HOURS
- STATE_COMPLETED

Supports multi-modal interaction: both voice transcripts and tactile/button choices,
so noisy field environments never trap adult learners.
"""

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import uuid
from sqlalchemy.orm import Session

from app.models import (
    ConfirmOption,
    LearnerProfileModel,
    MascotPayload,
    OnboardingSessionModel,
)
from app.services.entity_norm import (
    classify_context_tag,
    classify_target_tracks,
    normalize_age,
    normalize_confirmation,
    normalize_name,
    normalize_weekly_hours,
    parse_baseline_literacy,
)
from app.services.speech_router import speech_router

# State Constants
STATE_WELCOME = "STATE_WELCOME"
STATE_NAME = "STATE_NAME"
STATE_AGE_WORK = "STATE_AGE_WORK"
STATE_BASELINE = "STATE_BASELINE"
STATE_TRACKS_HOURS = "STATE_TRACKS_HOURS"
STATE_COMPLETED = "STATE_COMPLETED"

# Load i18n Prompts
PROMPTS_PATH = Path(__file__).resolve().parent.parent / "data" / "prompts_i18n.json"
with open(PROMPTS_PATH, "r", encoding="utf-8") as f:
    PROMPTS_DATA = json.load(f)


def get_prompt_text(script_key: str, lang: str, **kwargs) -> str:
    """Retrieves formatted i18n script text for a specific step."""
    scripts = PROMPTS_DATA.get("scripts", {}).get(script_key, {})
    template = scripts.get(lang) or scripts.get("en", "")
    try:
        return template.format(**kwargs)
    except Exception:
        return template


def get_motivational_vignette(age_cohort: str, context_tag: str, lang: str = "en") -> str:
    """Retrieves an age- and context-matched motivational script."""
    vignettes = PROMPTS_DATA.get("vignettes", {})
    cohort_data = vignettes.get(age_cohort) or vignettes.get("36-55", {})
    context_data = cohort_data.get(context_tag) or cohort_data.get("WORK", {})
    return context_data.get(lang) or context_data.get("en", "")


def get_help_prompt(screen_id: str, lang: str = "en") -> str:
    """Retrieves screen-level help instruction text."""
    help_screens = PROMPTS_DATA.get("help_screens", {})
    screen_entry = help_screens.get(screen_id) or help_screens.get("SCREEN_DASHBOARD", {})
    return screen_entry.get(lang) or screen_entry.get("en", "")


def get_frustration_intervention_text(lang: str = "en") -> str:
    """Retrieves gentle, encouraging intervention text when frustration is detected."""
    interventions = PROMPTS_DATA.get("frustration_interventions", {})
    return interventions.get(lang) or interventions.get("en", "")


class DialogueFSM:
    """Deterministic state machine governing mascot onboarding and user dialogues."""

    @staticmethod
    def get_or_create_session(db: Session, session_id: Optional[str] = None, lang: str = "en") -> OnboardingSessionModel:
        """Retrieves existing session or initializes a fresh one."""
        if session_id:
            session = db.query(OnboardingSessionModel).filter(OnboardingSessionModel.session_id == session_id).first()
            if session:
                return session

        new_id = session_id or str(uuid.uuid4())
        session = OnboardingSessionModel(
            session_id=new_id,
            current_state=STATE_WELCOME,
            language=lang or "en",
            draft_data="{}",
            history="[]",
            retry_count=0,
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        return session

    @classmethod
    async def process_step(
        cls,
        db: Session,
        session_id: Optional[str] = None,
        language: Optional[str] = None,
        transcript: Optional[str] = None,
        asr_confidence: float = 1.0,
        confirm_choice: Optional[str] = None,
        frustration_detected: bool = False,
    ) -> MascotPayload:
        """Processes one turn of the onboarding dialogue."""
        lang = (language or "en").lower()
        if lang not in {"kn", "hi", "ta", "en"}:
            lang = "en"

        session = cls.get_or_create_session(db, session_id, lang)
        draft = session.get_draft()
        current_state = session.current_state

        # Update language if explicitly provided
        if language and language != session.language:
            session.language = lang
            db.commit()

        # Handle frustration: increment counter if high frustration persists
        if frustration_detected:
            session.retry_count = (session.retry_count or 0) + 1
        else:
            session.retry_count = 0
        db.commit()

        # Normalize incoming text input
        input_text = (transcript or "").strip()
        choice = (confirm_choice or "").strip().lower()

        # Detect spoken confirmation if choice not directly passed as button ID
        spoken_confirm, confirm_conf = normalize_confirmation(input_text)
        effective_choice = choice or (spoken_confirm if spoken_confirm else "")

        # Dispatch based on current state
        if current_state == STATE_WELCOME:
            payload = await cls._handle_welcome(session, draft, lang, input_text, effective_choice)
        elif current_state == STATE_NAME:
            payload = await cls._handle_name(session, draft, lang, input_text, effective_choice, asr_confidence)
        elif current_state == STATE_AGE_WORK:
            payload = await cls._handle_age_work(session, draft, lang, input_text, effective_choice, asr_confidence)
        elif current_state == STATE_BASELINE:
            payload = await cls._handle_baseline(session, draft, lang, input_text, effective_choice)
        elif current_state == STATE_TRACKS_HOURS:
            payload = await cls._handle_tracks_hours(db, session, draft, lang, input_text, effective_choice)
        elif current_state == STATE_COMPLETED:
            payload = await cls._handle_completed(session, draft, lang)
        else:
            session.current_state = STATE_WELCOME
            db.commit()
            payload = await cls._handle_welcome(session, draft, lang, input_text, effective_choice)

        payload.session_id = session.session_id

        # Inject encouragement prefix if user shows frustration
        if frustration_detected:
            calming_text = get_frustration_intervention_text(lang)
            payload.speech_text = f"{calming_text} {payload.speech_text}"
            payload.mascot_emotion = "patient"
            payload.frustration_detected = True

        # Generate cached audio URL for final speech text
        audio_url, _, _ = await speech_router.speak(payload.speech_text, language=lang)
        payload.audio_url = audio_url

        # Save session history
        session.append_history({
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "state": current_state,
            "next_state": payload.state,
            "input_text": input_text,
            "choice": effective_choice,
            "mascot_speech": payload.speech_text,
        })
        db.commit()

        return payload

    @classmethod
    async def _handle_welcome(
        cls,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
        input_text: str,
        choice: str,
    ) -> MascotPayload:
        """Step 1: Welcome & Language verification."""
        # Language selection buttons
        lang_options = [
            ConfirmOption(id="lang_kn", label="ಕನ್ನಡ (Kannada)", icon="🗣️", value="kn"),
            ConfirmOption(id="lang_hi", label="हिन्दी (Hindi)", icon="🗣️", value="hi"),
            ConfirmOption(id="lang_ta", label="தமிழ் (Tamil)", icon="🗣️", value="ta"),
            ConfirmOption(id="lang_en", label="English", icon="🗣️", value="en"),
        ]

        # If user picked a language choice or clicked next
        if choice in {"lang_kn", "lang_hi", "lang_ta", "lang_en"} or choice in {"kn", "hi", "ta", "en"}:
            selected_lang = choice.replace("lang_", "")
            session.language = selected_lang
            session.current_state = STATE_NAME
            session.set_draft(draft)
            speech_text = get_prompt_text("name_ask", selected_lang)
            return MascotPayload(
                state=STATE_NAME,
                mascot_emotion="friendly",
                speech_text=speech_text,
                parsed_entities={"language": selected_lang},
                confidence=1.0,
                requires_visual_confirm=False,
                next_action="listen",
            )

        # If user spoke something in welcome state
        if input_text:
            session.current_state = STATE_NAME
            session.set_draft(draft)
            speech_text = get_prompt_text("name_ask", lang)
            return MascotPayload(
                state=STATE_NAME,
                mascot_emotion="friendly",
                speech_text=speech_text,
                parsed_entities={"language": lang},
                confidence=0.9,
                requires_visual_confirm=False,
                next_action="listen",
            )

        # Default initial greeting
        welcome_text = get_prompt_text("welcome", lang)
        return MascotPayload(
            state=STATE_WELCOME,
            mascot_emotion="friendly",
            speech_text=welcome_text,
            parsed_entities={"available_languages": ["kn", "hi", "ta", "en"]},
            confidence=1.0,
            requires_visual_confirm=True,
            confirm_options=lang_options,
            next_action="prompt_choice",
        )

    @classmethod
    async def _handle_name(
        cls,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
        input_text: str,
        choice: str,
        asr_confidence: float,
    ) -> MascotPayload:
        """Step 2: Spoken Name Capture & Confirmation."""
        pending_name = draft.get("pending_name")

        # 1. If currently waiting for confirmation of a previously captured name
        if pending_name:
            if choice == "yes":
                # Confirmed! Commit name and proceed to Age & Work
                draft["name"] = pending_name
                draft.pop("pending_name", None)
                session.current_state = STATE_AGE_WORK
                session.set_draft(draft)

                speech_text = get_prompt_text("age_work_ask", lang, name=pending_name)
                return MascotPayload(
                    state=STATE_AGE_WORK,
                    mascot_emotion="encouraging",
                    speech_text=speech_text,
                    parsed_entities={"name": pending_name},
                    confidence=1.0,
                    requires_visual_confirm=False,
                    next_action="listen",
                )
            elif choice == "no":
                # User rejected; re-ask name
                draft.pop("pending_name", None)
                session.set_draft(draft)
                speech_text = get_prompt_text("name_ask", lang)
                return MascotPayload(
                    state=STATE_NAME,
                    mascot_emotion="patient",
                    speech_text=speech_text,
                    parsed_entities={},
                    confidence=1.0,
                    requires_visual_confirm=False,
                    next_action="listen",
                )

        # 2. Extract name from input transcript
        if input_text:
            extracted_name, conf, needs_confirm = normalize_name(input_text)
            draft["pending_name"] = extracted_name
            session.set_draft(draft)

            confirm_text = get_prompt_text("name_confirm", lang, name=extracted_name)
            options = [
                ConfirmOption(id="yes", label=f"✓ {extracted_name}", icon="✅", value=extracted_name),
                ConfirmOption(id="no", label="✗ Re-speak", icon="🔄", value="retry"),
            ]

            return MascotPayload(
                state=STATE_NAME,
                mascot_emotion="thoughtful",
                speech_text=confirm_text,
                parsed_entities={"extracted_name": extracted_name},
                confidence=round(conf * asr_confidence, 2),
                requires_visual_confirm=True,
                confirm_options=options,
                next_action="prompt_choice",
            )

        # If empty input, re-prompt
        speech_text = get_prompt_text("name_ask", lang)
        return MascotPayload(
            state=STATE_NAME,
            mascot_emotion="friendly",
            speech_text=speech_text,
            parsed_entities={},
            confidence=0.8,
            requires_visual_confirm=False,
            next_action="listen",
        )

    @classmethod
    async def _handle_age_work(
        cls,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
        input_text: str,
        choice: str,
        asr_confidence: float,
    ) -> MascotPayload:
        """Step 3: Age & Livelihood/Work Context Mapping."""
        user_name = draft.get("name", "Friend")
        pending_age = draft.get("pending_age")
        pending_work = draft.get("pending_work")

        # 1. Handle confirmation
        if pending_age is not None and pending_work is not None:
            if choice == "yes":
                draft["age"] = pending_age
                draft["age_cohort"] = draft.get("pending_cohort", "36-55")
                draft["life_context"] = pending_work
                draft.pop("pending_age", None)
                draft.pop("pending_work", None)
                draft.pop("pending_cohort", None)

                session.age_cohort = draft["age_cohort"]
                session.context_tag = draft["life_context"]
                session.current_state = STATE_BASELINE
                session.set_draft(draft)

                # Fetch matched motivational vignette
                vignette = get_motivational_vignette(draft["age_cohort"], draft["life_context"], lang)
                baseline_ask = get_prompt_text("baseline_ask", lang)
                speech_text = f"{vignette} {baseline_ask}"

                options = [
                    ConfirmOption(id="baseline_sign_yes", label="Yes, I can sign", icon="✍️", value="can_sign"),
                    ConfirmOption(id="baseline_sign_no", label="No, I want to learn", icon="🌱", value="start_fresh"),
                ]

                return MascotPayload(
                    state=STATE_BASELINE,
                    mascot_emotion="encouraging",
                    speech_text=speech_text,
                    parsed_entities={
                        "age": draft["age"],
                        "age_cohort": draft["age_cohort"],
                        "life_context": draft["life_context"],
                    },
                    confidence=1.0,
                    requires_visual_confirm=True,
                    confirm_options=options,
                    next_action="prompt_choice",
                )
            elif choice == "no":
                draft.pop("pending_age", None)
                draft.pop("pending_work", None)
                session.set_draft(draft)
                speech_text = get_prompt_text("age_work_ask", lang, name=user_name)
                return MascotPayload(
                    state=STATE_AGE_WORK,
                    mascot_emotion="patient",
                    speech_text=speech_text,
                    parsed_entities={},
                    confidence=1.0,
                    requires_visual_confirm=False,
                    next_action="listen",
                )

        # 2. Parse from input text
        if input_text:
            age, cohort, age_conf, _ = normalize_age(input_text)
            context_tag, work_conf = classify_context_tag(input_text)

            # Fallbacks if only partial detected
            final_age = age if age is not None else draft.get("age", 40)
            final_cohort = cohort or ("18-35" if final_age <= 35 else ("36-55" if final_age <= 55 else "56+"))
            final_work = context_tag

            draft["pending_age"] = final_age
            draft["pending_cohort"] = final_cohort
            draft["pending_work"] = final_work
            session.set_draft(draft)

            confirm_text = get_prompt_text(
                "age_work_confirm",
                lang,
                age=final_age,
                work_tag=final_work,
            )
            options = [
                ConfirmOption(id="yes", label=f"✓ Age {final_age}, {final_work}", icon="✅", value="confirm"),
                ConfirmOption(id="no", label="✗ Re-enter", icon="🔄", value="retry"),
            ]

            return MascotPayload(
                state=STATE_AGE_WORK,
                mascot_emotion="thoughtful",
                speech_text=confirm_text,
                parsed_entities={
                    "age": final_age,
                    "age_cohort": final_cohort,
                    "context_tag": final_work,
                },
                confidence=round(min(age_conf, work_conf) * asr_confidence, 2),
                requires_visual_confirm=True,
                confirm_options=options,
                next_action="prompt_choice",
            )

        speech_text = get_prompt_text("age_work_ask", lang, name=user_name)
        return MascotPayload(
            state=STATE_AGE_WORK,
            mascot_emotion="friendly",
            speech_text=speech_text,
            parsed_entities={},
            confidence=0.8,
            requires_visual_confirm=False,
            next_action="listen",
        )

    @classmethod
    async def _handle_baseline(
        cls,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
        input_text: str,
        choice: str,
    ) -> MascotPayload:
        """Step 4: Baseline literacy & signature readiness without keyboard entry."""
        baseline_data = draft.get("baseline_literacy", {})

        # Handle quick button choice or transcript
        if choice in {"baseline_sign_yes", "yes"}:
            baseline_data = {"can_sign": True, "schooling_level": "minimal", "reading_comfort": "beginner"}
        elif choice in {"baseline_sign_no", "no"}:
            baseline_data = {"can_sign": False, "schooling_level": "none", "reading_comfort": "beginner"}
        elif input_text:
            baseline_data = parse_baseline_literacy(input_text)
        else:
            baseline_data = {"can_sign": False, "schooling_level": "none", "reading_comfort": "beginner"}

        draft["baseline_literacy"] = baseline_data
        session.current_state = STATE_TRACKS_HOURS
        session.set_draft(draft)

        tracks_ask = get_prompt_text("tracks_hours_ask", lang)
        options = [
            ConfirmOption(id="track_read_num", label="Reading + Math (Recommended)", icon="📚", value=["READING_WRITING", "NUMERACY"]),
            ConfirmOption(id="track_all", label="All: Reading, Math & Mobile", icon="📱", value=["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"]),
            ConfirmOption(id="track_num_only", label="Math & Money Only", icon="💵", value=["NUMERACY"]),
        ]

        return MascotPayload(
            state=STATE_TRACKS_HOURS,
            mascot_emotion="encouraging",
            speech_text=tracks_ask,
            parsed_entities={"baseline_literacy": baseline_data},
            confidence=1.0,
            requires_visual_confirm=True,
            confirm_options=options,
            next_action="prompt_choice",
        )

    @classmethod
    async def _handle_tracks_hours(
        cls,
        db: Session,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
        input_text: str,
        choice: str,
    ) -> MascotPayload:
        """Step 5: Target Tracks, Hours, and Time Slots."""
        user_name = draft.get("name", "Friend")

        # Determine tracks
        tracks = ["READING_WRITING", "NUMERACY"]
        if choice == "track_all":
            tracks = ["READING_WRITING", "NUMERACY", "DIGITAL_PHONE"]
        elif choice == "track_num_only":
            tracks = ["NUMERACY"]
        elif input_text:
            extracted_tracks, _ = classify_target_tracks(input_text)
            if extracted_tracks:
                tracks = extracted_tracks

        # Determine weekly hours (default 4)
        hours, _, _ = normalize_weekly_hours(input_text if input_text else "")

        # Commit to profile
        profile_id = str(uuid.uuid4())
        draft["target_tracks"] = tracks
        draft["weekly_available_hours"] = hours
        draft["preferred_slot"] = "EVENING"
        draft["profile_id"] = profile_id

        # Persist LearnerProfileModel
        learner_profile = LearnerProfileModel(
            id=profile_id,
            session_id=session.session_id,
            name=user_name,
            age=int(draft.get("age", 40)),
            age_cohort=draft.get("age_cohort", "36-55"),
            primary_language=session.language,
            life_context=draft.get("life_context", "WORK"),
            baseline_literacy=json.dumps(draft.get("baseline_literacy", {}), ensure_ascii=False),
            target_tracks=json.dumps(tracks, ensure_ascii=False),
            weekly_available_hours=hours,
            preferred_slot="EVENING",
            day_1_streak_active=True,
            created_at=datetime.now(timezone.utc),
        )
        db.add(learner_profile)

        session.current_state = STATE_COMPLETED
        session.set_draft(draft)
        db.commit()

        summary_text = get_prompt_text("completed_summary", lang, name=user_name)
        options = [
            ConfirmOption(id="go_dashboard", label="🚀 Start Lesson 1", icon="🎯", value="dashboard"),
        ]

        return MascotPayload(
            state=STATE_COMPLETED,
            mascot_emotion="celebrating",
            speech_text=summary_text,
            parsed_entities={
                "profile_id": profile_id,
                "name": user_name,
                "tracks": tracks,
                "weekly_hours": hours,
                "day_1_streak": True,
            },
            confidence=1.0,
            requires_visual_confirm=True,
            confirm_options=options,
            next_action="show_dashboard",
        )

    @classmethod
    async def _handle_completed(
        cls,
        session: OnboardingSessionModel,
        draft: Dict[str, Any],
        lang: str,
    ) -> MascotPayload:
        """Step 6: Completed Onboarding summary view."""
        user_name = draft.get("name", "Friend")
        summary_text = get_prompt_text("completed_summary", lang, name=user_name)
        return MascotPayload(
            state=STATE_COMPLETED,
            mascot_emotion="celebrating",
            speech_text=summary_text,
            parsed_entities=draft,
            confidence=1.0,
            requires_visual_confirm=False,
            next_action="show_dashboard",
        )
