"""Mascot API endpoints for speech transcription, TTS, dialogue onboarding, prosody frustration checks, and ubiquitous screen help."""

from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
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
