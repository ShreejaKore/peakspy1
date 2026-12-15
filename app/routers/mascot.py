"""Mascot API endpoints for speech transcription, TTS, dialogue onboarding, prosody frustration checks, and ubiquitous screen help."""

from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.models import (
    HelpRequest,
    MascotPayload,
    OnboardingStepRequest,
    ProsodyCheckRequest,
    ProsodyCheckResponse,
    SpeakRequest,
    SpeakResponse,
    TranscribeResponse,
    get_db,
)
from app.services.dialogue_fsm import (
    DialogueFSM,
    get_frustration_intervention_text,
    get_help_prompt,
    get_motivational_vignette,
)
from app.services.prosody import estimate_frustration
from app.services.speech_router import speech_router

router = APIRouter(prefix="/api/mascot", tags=["Voice Mascot"])


@router.post(
    "/speech/transcribe",
    response_model=TranscribeResponse,
    summary="Transcribe uploaded speech audio with Indic ASR and prosody frustration estimation",
)
async def transcribe_audio(
    file: UploadFile = File(..., description="Audio file in WAV, MP3, or WebM format"),
    language: str = Form("en", description="kn, hi, ta, or en"),
):
    """
    Transcribes spoken Indic audio and evaluates acoustic frustration in real time.
    Raw audio buffers are immediately discarded from memory after analysis.
    """
    try:
        audio_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to read audio stream: {str(exc)}",
        )

    # 1. Acoustic Prosody & Frustration Estimation
    frustration_score, frustration_detected, _ = estimate_frustration(audio_bytes=audio_bytes)

    # 2. Indic ASR Transcription
    transcript, confidence, provider = await speech_router.transcribe(audio_bytes, language=language)

    # Memory cleanup
    del audio_bytes

    return TranscribeResponse(
        transcript=transcript,
        language=language,
        confidence=confidence,
        provider=provider,
        frustration_detected=frustration_detected,
        frustration_score=frustration_score,
    )


@router.post(
    "/speech/speak",
    response_model=SpeakResponse,
    summary="Synthesize mascot voice speech audio (cached under /static/audio/)",
)
async def speak_text(payload: SpeakRequest):
    """
    Synthesizes speech using external Indic TTS or local deterministic WAV generator.
    Returns static URL for immediate playback.
    """
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Text cannot be empty")

    audio_url, duration, cached = await speech_router.speak(
        text=payload.text,
        language=payload.language,
        speed=payload.speed or 1.0,
    )

    return SpeakResponse(
        audio_url=audio_url,
        duration_estimate_sec=duration,
        cached=cached,
        format="audio/wav",
    )


@router.post(
    "/onboarding/step",
    response_model=MascotPayload,
    summary="Execute one turn of the deterministic 4-step adult learner onboarding state machine",
)
async def onboarding_step(
    request: OnboardingStepRequest,
    db: Session = Depends(get_db),
):
    """
    Progresses the onboarding state machine.
    Accepts either spoken speech transcripts or visual touch/button choices.
    """
    frustration_detected = False

    # Check client or edge acoustic metrics if provided
    if request.audio_metrics:
        score, frustration_detected, _ = estimate_frustration(
            pause_ratio=request.audio_metrics.pause_ratio,
            speech_rate=request.audio_metrics.speech_rate,
            energy_variance=request.audio_metrics.energy_variance,
            retry_count=request.audio_metrics.retry_count or 0,
        )

    payload = await DialogueFSM.process_step(
        db=db,
        session_id=request.session_id,
        language=request.language,
        transcript=request.transcript,
        asr_confidence=request.asr_confidence or 1.0,
        confirm_choice=request.confirm_choice,
        frustration_detected=frustration_detected,
    )

    return payload


@router.post(
    "/prosody/check",
    response_model=ProsodyCheckResponse,
    summary="Acoustic frustration check given metric inputs",
)
async def check_prosody(request: ProsodyCheckRequest):
    """
    Evaluates acoustic frustration from pause ratio, energy variance, speech rate, and retry count.
    """
    score, detected, indicators = estimate_frustration(
        pause_ratio=request.pause_ratio,
        speech_rate=request.speech_rate,
        energy_variance=request.energy_variance,
        retry_count=request.retry_count or 0,
    )

    encouragement = get_frustration_intervention_text("en") if detected else None

    return ProsodyCheckResponse(
        frustration_detected=detected,
        frustration_score=score,
        indicators=indicators,
        encouragement_text=encouragement,
    )


@router.post(
    "/help",
    response_model=MascotPayload,
    summary="Ubiquitous audio help for any app screen tailored to age cohort and context",
)
async def get_screen_help(request: HelpRequest):
    """
    Provides immediate voice assistance and encouragement on any screen
    (e.g., SCREEN_DASHBOARD, SCREEN_LETTER_PRACTICE, SCREEN_CURRENCY_COUNT, SCREEN_UPI_PRACTICE).
    """
    lang = request.language if request.language in {"kn", "hi", "ta", "en"} else "en"

    # Base screen explanation
    help_text = get_help_prompt(request.screen_id, lang=lang)

    # If age cohort & context tag provided, append relatable motivational vignette
    if request.age_cohort and request.context_tag:
        vignette = get_motivational_vignette(request.age_cohort, request.context_tag, lang=lang)
        full_text = f"{help_text} {vignette}"
    else:
        full_text = help_text

    # Synthesize audio
    audio_url, _, _ = await speech_router.speak(full_text, language=lang)

    return MascotPayload(
        state=f"HELP_{request.screen_id}",
        mascot_emotion="friendly",
        speech_text=full_text,
        audio_url=audio_url,
        parsed_entities={
            "screen_id": request.screen_id,
            "language": lang,
            "age_cohort": request.age_cohort,
            "context_tag": request.context_tag,
        },
        confidence=1.0,
        requires_visual_confirm=False,
        confirm_options=None,
        frustration_detected=False,
        next_action="listen",
    )


class ConverseRequest(BaseModel):
    profile_id: Optional[str] = None
    transcript: str
    language: str = "en"
    current_screen: Optional[str] = "SCREEN_DASHBOARD"
    current_question_context: Optional[str] = None


CONVERSE_REPLIES = {
    "REPEAT_QUESTION": {
        "en": "Sure! Let me repeat the question and options for you.",
        "kn": "ಖಂಡಿತ! ನಾನು ಪ್ರಶ್ನೆ ಮತ್ತು ಆಯ್ಕೆಗಳನ್ನು ಮತ್ತೊಮ್ಮೆ ಓದುತ್ತೇನೆ.",
        "hi": "ज़रूर! मैं प्रश्न और विकल्प फिर से पढ़ता हूँ।",
        "ta": "நிச்சயமாக! கேள்வி மற்றும் விருப்பங்களை மீண்டும் படிக்கிறேன்.",
        "te": "తప్పకుండా! ప్రశ్న మరియు ఎంపికలను మళ్ళీ చదువుతాను.",
        "mr": "नक्कीच! मी प्रश्न आणि पर्याय पुन्हा वाचतो.",
    },
    "OPEN_TIMETABLE": {
        "en": "Opening your personalized daily timetable now!",
        "kn": "ನಿಮ್ಮ ವೈಯಕ್ತಿಕ ದೈನಂದಿನ ವೇಳಾಪಟ್ಟಿಯನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ!",
        "hi": "आपकी व्यक्तिगत समय-सारणी खोल रहा हूँ!",
        "ta": "உங்கள் தனிப்பட்ட நேர அட்டவணையைத் திறக்கிறேன்!",
        "te": "మీ వ్యక్తిగత టైమ్‌టేబుల్ తెరుస్తున్నాను!",
        "mr": "तुमचे वैयक्तिक वेळापत्रक उघडत आहे!",
    },
    "START_LESSON": {
        "en": "Let us start your lesson together!",
        "kn": "ನಿಮ್ಮ ಪಾಠವನ್ನು ಜೊತೆಯಾಗಿ ಪ್ರಾರಂಭಿಸೋಣ!",
        "hi": "आइए आपका पाठ साथ में शुरू करें!",
        "ta": "உங்கள் பாடத்தைச் சேர்ந்து தொடங்குவோம்!",
        "te": "మీ పాఠాన్ని కలిసి ప్రారంభిద్దాం!",
        "mr": "चला तुमचा धडा एकत्र सुरू करूया!",
    },
    "OPEN_RECAP": {
        "en": "Opening your Quick Recap so you can review everything calmly.",
        "kn": "ತ್ವರಿತ ಪುನರಾವರ್ತನೆಯನ್ನು ತೆರೆಯುತ್ತಿದ್ದೇನೆ, ನಿಧಾನವಾಗಿ ನೋಡಿ.",
        "hi": "त्वरित दोहराव खोल रहा हूँ ताकि आप आराम से देख सकें।",
        "ta": "விரைவு மீள்பார்வையைத் திறக்கிறேன்.",
        "te": "త్వరిత పునశ్చరణ తెరుస్తున్నాను.",
        "mr": "जलद उजळणी उघडत आहे.",
    },
    "CHECK_STREAK": {
        "en": "Checking your streak and daily free-slot progress!",
        "kn": "ನಿಮ್ಮ ಸ್ಟ್ರೀಕ್ ಮತ್ತು ಇಂದಿನ ಪ್ರಗತಿಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇನೆ!",
        "hi": "आपकी स्ट्रीक और आज की प्रगति देख रहा हूँ!",
        "ta": "உங்கள் தொடர்ச்சி மற்றும் இன்றைய முன்னேற்றத்தைப் பார்க்கிறேன்!",
        "te": "మీ స్ట్రీక్ మరియు నేటి పురోగతిని చూస్తున్నాను!",
        "mr": "तुमची स्ट्रीक आणि आजची प्रगती तपासत आहे!",
    },
    "PAUSE_MASCOT": {
        "en": "I paused for you—what doubt can I help with?",
        "kn": "ನಾನು ನಿಲ್ಲಿಸಿದ್ದೇನೆ—ನಿಮಗೆ ಯಾವ ಸಂದೇಹವಿದೆ?",
        "hi": "मैं रुक गया हूँ—बताइए आपको क्या संदेह है?",
        "ta": "நான் நிறுத்திவிட்டேன்—உங்களுக்கு என்ன சந்தேகம்?",
        "te": "నేను ఆగిపోయాను—మీకు ఏ సందేహం ఉందో చెప్పండి?",
        "mr": "मी थांबलो आहे—तुम्हाला काय शंका आहे?",
    },
    "DOUBT_ANSWER": {
        "en": "Great question! Take your time—focus on the real-life example on screen, and tap Listen anytime if you want me to read it slowly.",
        "kn": "ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ! ನಿಧಾನವಾಗಿ ಪರದೆಯ ಮೇಲಿನ ಉದಾಹರಣೆಯನ್ನು ನೋಡಿ. ನಾನು ನಿಧಾನವಾಗಿ ಓದಬೇಕೆಂದರೆ ಕೇಳಿ ಬಟನ್ ಒತ್ತಿ.",
        "hi": "बहुत अच्छा सवाल! आराम से स्क्रीन पर दिए उदाहरण को देखें। धीरे से सुनने के लिए सुनें बटन दबाएं।",
        "ta": "நல்ல கேள்வி! திரையில் உள்ள உதாரணத்தை மெதுவாகப் பாருங்கள்.",
        "te": "మంచి ప్రశ్న! స్క్రీన్‌పై ఉన్న ఉదాహరణను నెమ్మదిగా చూడండి.",
        "mr": "छान प्रश्न! स्क्रीनवरील उदाहरण शांतपणे पहा.",
    },
}


@router.post("/converse", summary="Conversational Voice Mascot intent & doubt resolution")
async def converse_with_mascot(payload: ConverseRequest) -> Dict[str, Any]:
    text = (payload.transcript or "").lower()
    lang = payload.language if payload.language in {"en", "kn", "hi", "ta", "te", "mr"} else "en"

    action = "DOUBT_ANSWER"
    if any(k in text for k in ["repeat", "again", "ಮತ್ತೆ", "दोहरा", "மீண்டும்", "మళ్ళీ", "पुन्हा"]):
        action = "REPEAT_QUESTION"
    elif any(k in text for k in ["timetable", "schedule", "ವೇಳಾಪಟ್ಟಿ", "समय", "அட்டவணை", "టైమ్", "वेळापत्रक"]):
        action = "OPEN_TIMETABLE"
    elif any(k in text for k in ["lesson", "start", "teach", "ಪಾಠ", "पाठ", "பாடம்", "పాఠం", "धडा"]):
        action = "START_LESSON"
    elif any(k in text for k in ["recap", "review", "ಪುನರಾವರ್ತನೆ", "दोहराव", "மீள்பார்வை", "పునశ్చరణ", "उजळणी"]):
        action = "OPEN_RECAP"
    elif any(k in text for k in ["streak", "badge", "progress", "ಸ್ಟ್ರೀಕ್", "स्ट्रीक", "தொடர்ச்சி", "స్ట్రీక్"]):
        action = "CHECK_STREAK"
    elif any(k in text for k in ["stop", "pause", "wait", "doubt", "ನಿಲ್ಲಿಸಿ", "रुक", "நிறுத்து", "ఆపు", "थांब"]):
        action = "PAUSE_MASCOT"

    reply_text = CONVERSE_REPLIES[action].get(lang, CONVERSE_REPLIES[action]["en"])
    if action == "DOUBT_ANSWER" and payload.current_question_context:
        reply_text = f"{reply_text} ({payload.current_question_context[:80]})"

    audio_url, _, _ = await speech_router.speak(reply_text, language=lang)
    return {
        "action": action,
        "reply_text": reply_text,
        "audio_url": audio_url,
        "language": lang,
    }


class DoubtRequest(BaseModel):
    question: str
    language: str = "en"
    age_group: Optional[str] = "36-55"
    subject: Optional[str] = None
    lesson_title: Optional[str] = None
    slide_context: Optional[str] = None
    interrupted_by_bell: bool = False


LANG_NAMES = {
    "en": "English",
    "kn": "Kannada",
    "hi": "Hindi",
    "ta": "Tamil",
    "te": "Telugu",
    "mr": "Marathi",
}


@router.post("/doubt", summary="AI + Live Web Search Mascot Tutor for any spoken doubt")
async def answer_spoken_doubt(payload: DoubtRequest) -> Dict[str, Any]:
    import os
    lang = payload.language if payload.language in LANG_NAMES else "en"
    lang_name = LANG_NAMES[lang]
    question = (payload.question or "").strip()
    if not question:
        return {"reply": "Please ask your question—I am listening!", "source": "fallback", "language": lang}

    reply_text = ""
    source = "fallback"

    # 1. Primary Brain: Gemini 2.5 Flash with Google Search Grounding
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if api_key:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            bell_note = (
                " The learner tapped the Doubt Bell to pause the lesson; end by gently asking if they want to continue the lesson."
                if payload.interrupted_by_bell
                else ""
            )
            prompt = (
                f"You are FLUENT's friendly, patient 2D Hamster Tutor teaching an adult learner (age group {payload.age_group}). "
                f"Current lesson: {payload.lesson_title or 'General'}. Context: {payload.slide_context or 'None'}. "
                f"Answer this spoken question clearly in 100% {lang_name} using warm, simple, everyday words "
                f"(2 to 4 short sentences max, zero markdown bullets or asterisks so it sounds natural when spoken aloud).{bell_note}\n\n"
                f"Learner asked: {question}"
            )
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config={"tools": [{"google_search": {}}]},
            )
            if resp and resp.text:
                reply_text = resp.text.replace("*", "").replace("#", "").strip()
                source = "gemini_search"
        except Exception:
            reply_text = ""

    # 1b. Categorized Adult-Literacy Q&A Dataset Retrieval (< 50ms)
    if not reply_text:
        try:
            qa_path = Path(__file__).resolve().parent.parent / "data" / "literacy_qa_dataset.json"
            if qa_path.exists():
                qa_list = json.loads(qa_path.read_text(encoding="utf-8"))
                q_low = question.lower()
                best_item = None
                best_hits = 0
                for item in qa_list:
                    hits = sum(1 for kw in item.get("keywords", []) if kw in q_low)
                    if hits > best_hits:
                        best_hits = hits
                        best_item = item
                if best_item and best_hits > 0:
                    reply_text = best_item["answers"].get(lang) or best_item["answers"].get("en", "")
                    source = f"literacy_qa:{best_item['category']}"
        except Exception:
            reply_text = ""

    return {"reply": reply_text, "source": source, "language": lang}


class MascotChatRequest(BaseModel):
    profile_id: Optional[str] = "demo-shreeja-kore"
    question: Optional[str] = None
    message: Optional[str] = None
    language: str = "en"
    mode: str = "global_chat"
    current_route: Optional[str] = "dashboard"
    lesson_title: Optional[str] = None
    slide_text: Optional[str] = None
    history: Optional[list] = None
    user_context: Optional[Dict[str, Any]] = None
    lesson_context: Optional[Dict[str, Any]] = None
    onboarding_context: Optional[Dict[str, Any]] = None


@router.post("/chat", summary="Global Two-Way Voice Companion with Gemini 2.5 Flash & site actions")
async def mascot_chat(payload: MascotChatRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    from app.models import LearnerProfileModel
    from app.services.gemini_engine import run_gemini_engine

    lang = payload.language if payload.language in LANG_NAMES else "en"
    q = (payload.message or payload.question or "").strip()

    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == (payload.profile_id or "demo-shreeja-kore")).first()
    u_ctx = payload.user_context or (
        {
            "name": profile.name,
            "age_group": profile.age_cohort,
            "preferred_slot": profile.preferred_slot,
            "weekly_hours": profile.weekly_available_hours,
        }
        if profile
        else {}
    )
    l_ctx = payload.lesson_context or (
        {"lesson_title": payload.lesson_title, "slide_text": payload.slide_text}
        if payload.lesson_title or payload.slide_text
        else {}
    )

    res = run_gemini_engine(
        message=q,
        language=lang,
        mode=payload.mode,
        history=payload.history,
        user_context=u_ctx,
        lesson_context=l_ctx,
        onboarding_context=payload.onboarding_context,
    )
    return {
        "reply": res["reply"],
        "matched_values": res.get("matched_values", []),
        "keep_listening": res.get("keep_listening", True),
        "action": res.get("action", "none"),
        "action_payload": res.get("action_payload", {}),
        "language": res.get("action_payload", {}).get("language", lang),
    }
