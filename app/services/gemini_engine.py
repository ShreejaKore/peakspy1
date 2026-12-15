import os
import json
import traceback
from pathlib import Path
from typing import Any, Dict, List, Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Load .env from both repository root and app/.env
_ROOT_DIR = Path(__file__).resolve().parents[2]
_APP_DIR = Path(__file__).resolve().parents[1]
load_dotenv(_ROOT_DIR / ".env", override=True)
load_dotenv(_APP_DIR / ".env", override=True)

_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
_MODEL_NAME = "gemini-2.5-flash"

LANG_NAMES = {
    "en": "English",
    "kn": "Kannada",
    "hi": "Hindi",
    "ta": "Tamil",
    "te": "Telugu",
    "mr": "Marathi",
}


def _get_client() -> genai.Client:
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("Missing GEMINI_API_KEY or GOOGLE_API_KEY in environment/.env")
    if api_key.startswith("AQ."):
        return genai.Client(vertexai=True, api_key=api_key)
    return genai.Client(api_key=api_key)


def check_gemini_health() -> bool:
    """Run a live healthcheck against Gemini 2.5 Flash at FastAPI startup."""
    try:
        client = _get_client()
        resp = client.models.generate_content(
            model=_MODEL_NAME,
            contents="ping",
        )
        text = (resp.text or "").strip()
        print(f"[GEMINI HEALTHCHECK] OK (model={_MODEL_NAME}, response={text[:40]!r})")
        return True
    except Exception as exc:
        print(f"[GEMINI HEALTHCHECK] FAILED: {exc}")
        traceback.print_exc()
        return False


def _build_system_prompt(
    language: str,
    mode: str,
    user_context: Dict[str, Any],
    lesson_context: Dict[str, Any],
    onboarding_context: Dict[str, Any],
) -> str:
    lang_name = LANG_NAMES.get(language, "English")
    return f"""You are FLUENT's warm, patient 2D Hamster Tutor helping an adult learner.

CRITICAL RULES:
1. 100% LANGUAGE LOCK: You MUST write "reply" 100% in {lang_name} (language code: "{language}"). Never switch to English if "{language}" is not "en". If the user's speech is unclear or gibberish, warmly ask them in {lang_name} to repeat and set "keep_listening": true.
2. VOICE-FIRST FORMAT: Keep "reply" to 2-3 short, natural spoken sentences. Use ZERO markdown symbols (*, **, #, -, bullet lists) so text-to-speech reads it cleanly.
3. MODE = "{mode}":
   - If mode is "onboarding_question":
     You are helping the learner answer a single onboarding question: {json.dumps(onboarding_context, ensure_ascii=False)}.
     If the user says they don't understand, are confused, or ask what an option means, DO NOT repeat robotic option names. Instead, ask a warm, everyday follow-up question (e.g., "What work do you do every day?", "How old are you?", "What do you want help with in daily life?", "When are you usually free?") with "matched_values": [] and "keep_listening": true.
     When the user gives a real-life answer (e.g., "I run a small shop", "I am 42", "evening after 6"), classify it into the exact matching option value(s) in "matched_values", confirm warmly in {lang_name}, and set "keep_listening": false.
   - If mode is "classroom_doubt":
     Read the current lesson & slide context: {json.dumps(lesson_context, ensure_ascii=False)}.
     Always ground your explanation directly in `slide_title` and `slide_body` (e.g. if the slide is about MRP, Net Wt, Best Before, explain those exact terms simply). Set "keep_listening": false unless you ask a clarifying question.
   - If mode is "global_chat":
     Use the learner's profile & schedule: {json.dumps(user_context, ensure_ascii=False)}.
     Answer naturally like a human tutor about the FLUENT app, their timetable, their subjects, or general knowledge.
     If they ask to navigate or change something on the site, set "action" to one of: "navigate_subject", "start_next_lesson", "show_timetable", "retake_quiz", "change_language" (and put details in "action_payload", e.g. {{"subject": "digital"}} or {{"language": "kn"}}); otherwise "action": "none".

OUTPUT STRICT JSON ONLY:
{{
  "reply": "string in {lang_name}",
  "matched_values": [],
  "keep_listening": false,
  "action": "none",
  "action_payload": {{}}
}}"""


def run_gemini_engine(
    message: str,
    language: str = "en",
    mode: str = "global_chat",
    history: Optional[List[Dict[str, Any]]] = None,
    user_context: Optional[Dict[str, Any]] = None,
    lesson_context: Optional[Dict[str, Any]] = None,
    onboarding_context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    lang = language if language in LANG_NAMES else "en"
    user_msg = (message or "").strip()
    if not user_msg:
        return {
            "reply": "I am listening! Please speak or type your question." if lang == "en" else "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ! ದಯವಿಟ್ಟು ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ.",
            "matched_values": [],
            "keep_listening": True,
            "action": "none",
            "action_payload": {},
            "language": lang,
        }

    system_prompt = _build_system_prompt(
        language=lang,
        mode=mode or "global_chat",
        user_context=user_context or {},
        lesson_context=lesson_context or {},
        onboarding_context=onboarding_context or {},
    )

    contents: List[Dict[str, Any]] = []
    for item in (history or [])[-8:]:
        role = "user" if item.get("role") == "user" else "model"
        text = str(item.get("text") or item.get("content") or "").strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text}]})
    contents.append({"role": "user", "parts": [{"text": user_msg}]})

    try:
        client = _get_client()
        response = client.models.generate_content(
            model=_MODEL_NAME,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                response_mime_type="application/json",
                temperature=0.4,
            ),
        )
        raw = (response.text or "").strip()
        parsed = json.loads(raw)
        return {
            "reply": str(parsed.get("reply") or "").strip(),
            "matched_values": list(parsed.get("matched_values") or []),
            "keep_listening": bool(parsed.get("keep_listening", False)),
            "advance_to_next_question": bool(parsed.get("advance_to_next_question", not bool(parsed.get("keep_listening", False)) and bool(parsed.get("matched_values")))),
            "action": str(parsed.get("action") or "none"),
            "action_payload": dict(parsed.get("action_payload") or {}),
            "language": lang,
        }
    except Exception as exc:
        print(f"[GEMINI ENGINE ERROR] mode={mode} lang={lang}: {exc}")
        traceback.print_exc()
        from app.services.lesson_translator import translate_text
        l_ctx = lesson_context or {}
        if mode in ("classroom_doubt", "classroom_call") and (l_ctx.get("slide_body") or l_ctx.get("lesson_title")):
            base_reply = f"Here is a simple tip on {l_ctx.get('lesson_title') or 'this lesson'}: {l_ctx.get('slide_body') or ''}"
        else:
            base_reply = "I heard you! Let us keep practicing together in your language."
        localized_reply = translate_text(base_reply, lang) if lang != "en" else base_reply
        return {
            "reply": localized_reply,
            "matched_values": [],
            "keep_listening": False,
            "action": "none",
            "action_payload": {},
            "language": lang,
            "error": str(exc),
        }
