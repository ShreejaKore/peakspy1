import json
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List

_CACHE_DIR = Path(__file__).resolve().parent.parent / "cache"
_CACHE_FILE = _CACHE_DIR / "translated_lessons.json"

SUPPORTED_LANGS = {"en", "hi", "kn", "ta", "te", "mr"}


def _load_cache() -> Dict[str, Any]:
    if _CACHE_FILE.exists():
        try:
            return json.loads(_CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save_cache(cache: Dict[str, Any]) -> None:
    try:
        _CACHE_DIR.mkdir(parents=True, exist_ok=True)
        _CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


_MEMORY_CACHE: Dict[str, Any] = _load_cache()


def _gtx_translate(text: str, target_lang: str) -> str:
    clean = str(text or "").strip()
    if not clean or target_lang == "en" or target_lang not in SUPPORTED_LANGS:
        return clean
    url = (
        f"https://translate.googleapis.com/translate_a/single"
        f"?client=gtx&sl=en&tl={urllib.parse.quote(target_lang)}&dt=t&q={urllib.parse.quote(clean)}"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    parts = [seg[0] for seg in (data[0] or []) if seg and seg[0]]
    return "".join(parts).strip() or clean


def translate_text(text: str, target_lang: str) -> str:
    clean = str(text or "").strip()
    if not clean or target_lang == "en" or target_lang not in SUPPORTED_LANGS:
        return clean

    cache_key = f"{target_lang}::{clean}"
    if cache_key in _MEMORY_CACHE:
        return _MEMORY_CACHE[cache_key]

    try:
        result = _gtx_translate(clean, target_lang)
        if result and result != clean:
            _MEMORY_CACHE[cache_key] = result
            _save_cache(_MEMORY_CACHE)
        return result
    except Exception as exc:
        print(f"[TRANSLATE ERROR] lang={target_lang}: {exc}")
        return clean


def translate_batch(texts: List[str], target_lang: str) -> List[str]:
    if target_lang == "en" or target_lang not in SUPPORTED_LANGS:
        return [str(t or "") for t in texts]

    results: List[str] = []
    missing_indices: List[int] = []
    missing_texts: List[str] = []

    for idx, txt in enumerate(texts):
        clean = str(txt or "").strip()
        if not clean:
            results.append("")
            continue
        cache_key = f"{target_lang}::{clean}"
        if cache_key in _MEMORY_CACHE:
            results.append(_MEMORY_CACHE[cache_key])
        else:
            results.append(clean)
            missing_indices.append(idx)
            missing_texts.append(clean)

    if missing_texts:
        # Use unique numeric marker line-by-line for fast single-request batch translation
        marker = "\n@@SPLIT_LINE@@\n"
        joined = marker.join(missing_texts)
        if len(joined) < 4000:
            try:
                translated_joined = _gtx_translate(joined, target_lang)
                parts = [p.strip() for p in translated_joined.split("@@SPLIT_LINE@@")]
                if len(parts) == len(missing_texts):
                    for idx, orig, tr in zip(missing_indices, missing_texts, parts):
                        final_tr = tr or orig
                        results[idx] = final_tr
                        if final_tr != orig:
                            _MEMORY_CACHE[f"{target_lang}::{orig}"] = final_tr
                    _save_cache(_MEMORY_CACHE)
                    return results
            except Exception as exc:
                print(f"[TRANSLATE BATCH ERROR] lang={target_lang}: {exc}")

        for idx, orig in zip(missing_indices, missing_texts):
            results[idx] = translate_text(orig, target_lang)

    return results


def translate_lesson_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    target_lang = str(payload.get("target_lang") or "en")
    if target_lang == "en" or target_lang not in SUPPORTED_LANGS:
        return payload

    lesson_id = str(payload.get("lesson_id") or payload.get("lesson_title") or "lesson")
    lesson_cache_key = f"LESSON::{target_lang}::{lesson_id}::{payload.get('lesson_title', '')}"
    if lesson_cache_key in _MEMORY_CACHE:
        cached = _MEMORY_CACHE[lesson_cache_key]
        if cached.get("lesson_title") and cached.get("lesson_title") != payload.get("lesson_title"):
            return cached

    slides = payload.get("slides") or []
    quiz_questions = payload.get("quiz_questions") or []

    strings_to_translate: List[str] = [
        str(payload.get("world_title") or ""),
        str(payload.get("lesson_title") or ""),
        str(payload.get("real_world_scenario") or ""),
    ]

    for s in slides:
        strings_to_translate.extend([
            str(s.get("label") or ""),
            str(s.get("callout") or ""),
            str(s.get("heading") or ""),
            str(s.get("body") or ""),
        ])

    for q in quiz_questions:
        strings_to_translate.append(str(q.get("question_text") or ""))
        for _, opt in (q.get("options") or {}).items():
            strings_to_translate.append(str(opt.get("text") or ""))
            strings_to_translate.append(str(opt.get("voice_feedback") or ""))

    translated = translate_batch(strings_to_translate, target_lang)
    cursor = 0

    out_world = translated[cursor]; cursor += 1
    out_title = translated[cursor]; cursor += 1
    out_scenario = translated[cursor]; cursor += 1

    out_slides = []
    for s in slides:
        s_copy = dict(s)
        s_copy["label"] = translated[cursor]; cursor += 1
        s_copy["callout"] = translated[cursor]; cursor += 1
        s_copy["heading"] = translated[cursor]; cursor += 1
        s_copy["body"] = translated[cursor]; cursor += 1
        out_slides.append(s_copy)

    out_quiz = []
    for q in quiz_questions:
        q_copy = dict(q)
        q_copy["question_text"] = translated[cursor]; cursor += 1
        new_opts = {}
        for opt_id, opt in (q.get("options") or {}).items():
            opt_copy = dict(opt)
            opt_copy["text"] = translated[cursor]; cursor += 1
            opt_copy["voice_feedback"] = translated[cursor]; cursor += 1
            new_opts[opt_id] = opt_copy
        q_copy["options"] = new_opts
        out_quiz.append(q_copy)

    result = {
        "lesson_id": lesson_id,
        "target_lang": target_lang,
        "world_title": out_world,
        "lesson_title": out_title,
        "real_world_scenario": out_scenario,
        "slides": out_slides,
        "quiz_questions": out_quiz,
    }
    if out_title != payload.get("lesson_title"):
        _MEMORY_CACHE[lesson_cache_key] = result
        _save_cache(_MEMORY_CACHE)
    return result
