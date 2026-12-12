"""Entity normalization service for multilingual Indic speech and text.

Supports Kannada (kn), Hindi (hi), Tamil (ta), and English (en).
Normalizes numbers, ages, weekly hours, names, context tags, and target tracks
using exact mapping, regex digit conversion, and RapidFuzz Levenshtein scoring.
"""

from dataclasses import dataclass
import difflib
import re
from typing import Any, Dict, List, Optional, Set, Tuple

try:
    from rapidfuzz import fuzz, process
except ImportError:
    # Graceful standard library fallback if rapidfuzz is not yet installed
    class _FuzzFallback:
        @staticmethod
        def ratio(s1: str, s2: str) -> float:
            return difflib.SequenceMatcher(None, str(s1).lower(), str(s2).lower()).ratio() * 100.0

        @staticmethod
        def partial_ratio(s1: str, s2: str) -> float:
            s1_l, s2_l = str(s1).lower(), str(s2).lower()
            if not s1_l or not s2_l:
                return 0.0
            if s1_l in s2_l or s2_l in s1_l:
                return 100.0
            return difflib.SequenceMatcher(None, s1_l, s2_l).ratio() * 100.0

    class _ProcessFallback:
        @staticmethod
        def extractOne(query: str, choices, scorer=None):
            if not choices:
                return None
            best_match = None
            best_score = -1.0
            scorer_fn = scorer if scorer else _FuzzFallback.ratio
            for choice in choices:
                score = scorer_fn(query, choice)
                if score > best_score:
                    best_score = score
                    best_match = choice
            return (best_match, best_score, 0)

    fuzz = _FuzzFallback()
    process = _ProcessFallback()

CONFIDENCE_THRESHOLD = 0.75

# ---------------------------------------------------------------------------
# Indic Script Digit Mappings
# ---------------------------------------------------------------------------
INDIC_DIGITS = {
    # Kannada
    "೦": "0", "೧": "1", "೨": "2", "೩": "3", "೪": "4",
    "೫": "5", "೬": "6", "೭": "7", "೮": "8", "೯": "9",
    # Devanagari (Hindi)
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
    # Tamil
    "௦": "0", "௧": "1", "௨": "2", "௩": "3", "௪": "4",
    "௫": "5", "௬": "6", "௭": "7", "௮": "8", "௯": "9",
}

# ---------------------------------------------------------------------------
# Multilingual Spoken Word to Number Dictionary
# ---------------------------------------------------------------------------
NUMBER_WORDS: Dict[str, int] = {
    # English
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40,
    "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,

    # Hindi (Devanagari & Transliterated)
    "शून्य": 0, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5,
    "छह": 6, "छ": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15,
    "सोलह": 16, "सत्रह": 17, "अठारह": 18, "उन्नीस": 19, "बीस": 20,
    "इक्कीस": 21, "बाईस": 22, "पच्चीस": 25, "तीस": 30, "पैंतीस": 35,
    "चालीस": 40, "पैंतालीस": 45, "पचास": 50, "पचपन": 55, "साठ": 60,
    "पैंसठ": 65, "सत्तर": 70, "अस्सी": 80, "नब्बे": 90,
    "shunya": 0, "ek": 1, "do": 2, "teen": 3, "chaar": 4, "char": 4,
    "paanch": 5, "panch": 5, "che": 6, "chheh": 6, "saat": 7, "aath": 8,
    "nau": 9, "das": 10, "gyarah": 11, "barah": 12, "terah": 13,
    "chaudah": 14, "pandrah": 15, "solah": 16, "satrah": 17, "atharah": 18,
    "unnis": 19, "bees": 20, "pachees": 25, "tees": 30, "paintis": 35,
    "chalis": 40, "chaalis": 40, "paintalis": 45, "pachas": 50, "pachpan": 55,
    "saath": 60, "sattar": 70, "assi": 80, "nabbe": 90,

    # Kannada (Script & Transliterated)
    "ಸೊನ್ನೆ": 0, "ಒಂದು": 1, "ಎರಡು": 2, "ಮೂರು": 3, "ನಾಲ್ಕು": 4, "ಐದು": 5,
    "ಆರು": 6, "ಏಳು": 7, "ಎಂಟು": 8, "ಒಂಬತ್ತು": 9, "ಹತ್ತು": 10,
    "ಹನ್ನೊಂದು": 11, "ಹನ್ನೆರಡು": 12, "ಹದಿಮೂರು": 13, "ಹದಿನಾಲ್ಕು": 14, "ಹದಿನೈದು": 15,
    "ಹದಿನಾರು": 16, "ಹದಿನೇಳು": 17, "ಹದಿನೆಂಟು": 18, "ಹತ್ತೊಂಬತ್ತು": 19, "ಇಪ್ಪತ್ತು": 20,
    "ಇಪ್ಪತ್ತೈದು": 25, "ಮೂವತ್ತು": 30, "ಮೂವತ್ತೈದು": 35, "ನಲವತ್ತು": 40, "ನಲವತ್ತೈದು": 45,
    "ಐವತ್ತು": 50, "ಐವತ್ತೈದು": 55, "ಅರವತ್ತು": 60, "ಎಪ್ಪತ್ತು": 70, "ಎಂಬತ್ತು": 80, "ತೊಂಬತ್ತು": 90,
    "sonne": 0, "ondu": 1, "eradu": 2, "mooru": 3, "naalku": 4, "nalku": 4,
    "aidu": 5, "aaru": 6, "elu": 7, "yelu": 7, "entu": 8, "ombattu": 9,
    "hattu": 10, "hannondu": 11, "hanneradu": 12, "hadimooru": 13,
    "hadinaalku": 14, "hadinaidu": 15, "ippattu": 20, "ippattaidu": 25,
    "moovattu": 30, "nalavattu": 40, "aivattu": 50, "aravattu": 60,
    "eppattu": 70, "embattu": 80, "tombattu": 90,

    # Tamil (Script & Transliterated)
    "பூஜ்ஜியம்": 0, "ஒன்று": 1, "ஒன்னு": 1, "இரண்டு": 2, "ரெண்டு": 2,
    "மூன்று": 3, "மூணு": 3, "நான்கு": 4, "நாலு": 4, "ஐந்து": 5, "அஞ்சு": 5,
    "ஆறு": 6, "ஏழு": 7, "எட்டு": 8, "ஒன்பது": 9, "பத்து": 10,
    "பதினொன்று": 11, "பன்னிரண்டு": 12, "பதின்மூன்று": 13, "பதினான்கு": 14, "பதினைந்து": 15,
    "இருபது": 20, "இருபத்தைந்து": 25, "முப்பது": 30, "நாற்பது": 40,
    "ஐம்பது": 50, "ஐம்பத்தைந்து": 55, "அறுபது": 60, "எழுபது": 70, "எண்பது": 80, "தொண்ணூறு": 90,
    "poojjiyam": 0, "ondru": 1, "onnu": 1, "irandu": 2, "rendu": 2,
    "moondru": 3, "moonu": 3, "naangu": 4, "naalu": 4, "aindhu": 5, "anju": 5,
    "aaru": 6, "ezhu": 7, "ettu": 8, "onbadhu": 9, "pathu": 10,
    "padhinondru": 11, "pannirandu": 12, "irubadhu": 20, "iravathu": 20,
    "muppadhu": 30, "naarpadhu": 40, "aimbadhu": 50, "arubadhu": 60,
    "ezhubadhu": 70, "enbadhu": 80, "thonnooru": 90,
}

# ---------------------------------------------------------------------------
# Affirmative / Negative Confirmation Dictionaries
# ---------------------------------------------------------------------------
CONFIRM_YES_SET = {
    "yes", "yeah", "yep", "sure", "correct", "right", "true", "ok", "okay",
    # Hindi
    "हाँ", "हाँजी", "सही", "ठीक", "बिल्कुल", "सही है", "यस",
    "haan", "hanji", "sahi", "theek", "bilkul", "sahi hai",
    # Kannada
    "ಹೌದು", "ಸರಿ", "ಖಂಡಿತ", "ಹೌದ್ರಿ", "ಕರಾರುವಾಕ್ಕು",
    "houdu", "haudu", "sari", "khanditha", "houdri",
    # Tamil
    "ஆம்", "ஆமாம்", "சரி", "நிச்சயமாக", "கரெக்ட்",
    "aam", "aamam", "sari", "nichayama", "correct",
}

CONFIRM_NO_SET = {
    "no", "nope", "wrong", "not right", "incorrect", "change",
    # Hindi
    "नहीं", "ना", "गलत", "नहीं है", "ना जी",
    "nahi", "nahin", "na", "galat", "nahi hai",
    # Kannada
    "ಇಲ್ಲ", "ತಪ್ಪು", "ಬೇಡ", "ಅಲ್ಲ",
    "illa", "tappu", "beda", "alla",
    # Tamil
    "இல்லை", "இல்ல", "தவறு", "வேண்டாம்",
    "illai", "illa", "thavaru", "thappu", "vendaam",
}

# ---------------------------------------------------------------------------
# Context Tag & Target Track Keyword Lexicons
# ---------------------------------------------------------------------------
CONTEXT_KEYWORDS: Dict[str, List[str]] = {
    "WORK": [
        "work", "job", "labor", "coolie", "tailor", "farming", "farmer", "agriculture",
        "carpenter", "mason", "driver", "shopkeeper", "maid", "security", "factory",
        "खेती", "काम", "मजदूरी", "दुकान", "दर्जी", "ड्राइवर", "नौकरी", "सिलाई",
        "kheti", "kaam", "majdoori", "darji", "driver", "naukri",
        "ಕೆಲಸ", "ಕೃಷಿ", "ರೈತ", "ದಿನಗೂಲಿ", "ಟೈಲರ್", "ಚಾಲಕ", "ಉದ್ಯೋಗ",
        "kelasa", "krishi", "raitha", "dinagooli", "chalaka",
        "வேலை", "விவசாயம்", "கூலி", "தையல்", "ஓட்டுநர்", "வியாபாரம்",
        "velai", "vivasayam", "kooli", "thaiyal",
    ],
    "MARKET": [
        "market", "bazaar", "shop", "vendor", "selling", "vegetable", "grocery", "kirana",
        "बाज़ार", "मंडी", "सब्जी", "किराना", "दुकानदार",
        "bazaar", "mandi", "sabzi", "kirana",
        "ಸಂತೆ", "ಮಾರುಕಟ್ಟೆ", "ಅಂಗಡಿ", "ತರಕಾರಿ",
        "sante", "marukatte", "angadi", "tarakari",
        "சந்தை", "கடை", "மளிகை", "காய்கறி",
        "santhai", "kadai", "maligai", "kaykari",
    ],
    "FAMILY": [
        "family", "home", "housewife", "children", "grandchildren", "homemaker", "parent",
        "परिवार", "घर", "गृहणी", "बच्चे", "पोते",
        "parivar", "ghar", "grihani", "bachhe",
        "ಮನೆ", "ಕುಟುಂಬ", "ಮಕ್ಕಳು", "ಮೊಮ್ಮಕ್ಕಳು", "ಗೃಹಿಣಿ",
        "mane", "kutumba", "makkalu", "mommakkalu", "grihini",
        "குடும்பம்", "வீடு", "குழந்தைகள்", "பேரப்பிள்ளைகள்", "குடும்பத் தலைவி",
        "kudumbam", "veedu", "kuzhandhaigal",
    ],
    "HEALTH": [
        "health", "hospital", "medicine", "doctor", "clinic", "pharmacy", "medical",
        "स्वास्थ्य", "अस्पताल", "दवा", "डॉक्टर", "इलाज",
        "swasthya", "aspatal", "dawa", "ilaj",
        "ಆರೋಗ್ಯ", "ಆಸ್ಪತ್ರೆ", "ಔಷಧಿ", "ಮಾತ್ರೆ",
        "arogya", "aspathre", "aushadhi",
        "ஆரோக்கியம்", "மருத்துவம்", "மருந்து", "மருத்துவர்",
        "aarokkiyam", "maruthuvam", "marundhu",
    ],
}

TRACK_KEYWORDS: Dict[str, List[str]] = {
    "READING_WRITING": [
        "reading", "writing", "letters", "alphabet", "sign", "signature", "words",
        "पढ़ना", "लिखना", "अक्षर", "हस्ताक्षर", "किताब",
        "padhna", "likhna", "akshar", "hastakshar", "sign",
        "ಓದು", "ಬರಹ", "ಅಕ್ಷರ", "ಸಹಿ", "ಪುಸ್ತಕ",
        "odu", "baraha", "akshara", "sahi",
        "வாசிப்பு", "எழுதுதல்", "எழுத்து", "கையெழுத்து",
        "vasippu", "ezhuthu", "kaiyezhuthu",
    ],
    "NUMERACY": [
        "numeracy", "math", "numbers", "money", "currency", "cash", "calculation", "change",
        "हिसाब", "किताब", "गिनती", "संख्या", "पैसे", "रुपये", "नोट", "जोड़",
        "hisab", "ginti", "paise", "rupaye", "note", "numbers",
        "ಲೆಕ್ಕ", "ಗಣಿತ", "ಸಂಖ್ಯೆ", "ಹಣ", "ರೂಪಾಯಿ", "ನೋಟು",
        "lekka", "ganitha", "sankhye", "hana", "roopayi", "note",
        "கணக்கு", "எண்கள்", "பணம்", "ரூபாய்", "சில்லறை",
        "kanakku", "engal", "panam", "roobai", "cillarai",
    ],
    "DIGITAL_PHONE": [
        "phone", "mobile", "smartphone", "upi", "qr", "whatsapp", "online", "digital",
        "फोन", "मोबाइल", "स्मार्टफोन", "यूपीआई", "व्हाट्सएप", "क्यूआर",
        "phone", "mobile", "smartphone", "upi", "whatsapp", "qr",
        "ಫೋನ್", "ಮೊಬೈಲ್", "ಸ್ಮಾರ್ಟ್‌ಫೋನ್", "ಯುಪಿಐ", "ಆನ್‌ಲೈನ್",
        "phone", "mobile", "smartphone", "upi",
        "போன்", "மொபைல்", "ஸ்மார்ட்போன்", "யுபிஐ",
        "phone", "mobile", "smartphone", "upi",
    ],
}


# ---------------------------------------------------------------------------
# Normalization Functions
# ---------------------------------------------------------------------------
def transliterate_indic_digits(text: str) -> str:
    """Replaces native Indic numeral glyphs with standard 0-9 digits."""
    result = []
    for ch in text:
        result.append(INDIC_DIGITS.get(ch, ch))
    return "".join(result)


def extract_numbers_from_text(text: str) -> List[int]:
    """Finds all explicit or spoken numbers in the text."""
    clean_text = transliterate_indic_digits(text.lower())
    found: List[int] = []

    # 1. Regex search for standalone digit sequences
    digits = re.findall(r"\b\d+\b", clean_text)
    for d in digits:
        try:
            found.append(int(d))
        except ValueError:
            pass

    # 2. Tokenize and search spoken word dictionaries
    # Remove punctuation
    tokens = re.findall(r"[\w\u0900-\u097F\u0C80-\u0CFF\u0B80-\u0BFF]+", clean_text)
    i = 0
    while i < len(tokens):
        token = tokens[i]
        if token in NUMBER_WORDS:
            val = NUMBER_WORDS[token]
            # Check for two-part numbers, e.g., "twenty five" or "aimbathu rendu"
            if i + 1 < len(tokens):
                next_token = tokens[i + 1]
                if next_token in NUMBER_WORDS and 1 <= NUMBER_WORDS[next_token] <= 9:
                    if val in {20, 30, 40, 50, 60, 70, 80, 90}:
                        val += NUMBER_WORDS[next_token]
                        i += 1
            found.append(val)
        else:
            # Fuzzy check against number word keys if length > 3
            if len(token) >= 3:
                match, score, _ = process.extractOne(
                    token,
                    NUMBER_WORDS.keys(),
                    scorer=fuzz.ratio,
                ) or (None, 0, None)
                if match and score >= 85:
                    found.append(NUMBER_WORDS[match])
        i += 1

    return found


def normalize_age(text: str) -> Tuple[Optional[int], Optional[str], float, bool]:
    """
    Extracts age and assigns age cohort: '18-35', '36-55', or '56+'.
    Returns (age, age_cohort, confidence, needs_confirmation).
    """
    if not text:
        return None, None, 0.0, True

    numbers = extract_numbers_from_text(text)
    # Filter reasonable adult ages (16 to 99)
    valid_ages = [n for n in numbers if 16 <= n <= 99]

    if not valid_ages:
        # Fallback heuristic: check if user said single digits that could mean something else
        return None, None, 0.0, True

    age = valid_ages[0]
    confidence = 0.95 if str(age) in text else 0.82

    if age <= 35:
        cohort = "18-35"
    elif age <= 55:
        cohort = "36-55"
    else:
        cohort = "56+"

    needs_confirm = confidence < CONFIDENCE_THRESHOLD or len(valid_ages) > 1
    return age, cohort, confidence, needs_confirm


def normalize_weekly_hours(text: str) -> Tuple[Optional[int], float, bool]:
    """
    Extracts weekly hours, clamping to reasonable range [2, 14].
    Returns (hours, confidence, needs_confirmation).
    """
    if not text:
        return 4, 0.5, True

    numbers = extract_numbers_from_text(text)
    valid_hours = [n for n in numbers if 1 <= n <= 40]

    if not valid_hours:
        # Default to recommended 4 hours/week for adult learners
        return 4, 0.6, True

    raw_hours = valid_hours[0]
    # Clamp into pedagogical recommended adult literacy range: 2 to 14
    clamped_hours = max(2, min(raw_hours, 14))
    confidence = 0.9 if str(raw_hours) in text else 0.8
    needs_confirm = (raw_hours != clamped_hours) or (confidence < CONFIDENCE_THRESHOLD)

    return clamped_hours, confidence, needs_confirm


def normalize_confirmation(text: str) -> Tuple[Optional[str], float]:
    """
    Detects affirmative ('yes') or negative ('no') intent from text/voice.
    Returns ('yes'|'no'|None, confidence).
    """
    if not text:
        return None, 0.0

    clean = text.strip().lower()

    # Exact token checks
    tokens = clean.split()
    for tok in tokens:
        if tok in CONFIRM_YES_SET:
            return "yes", 0.98
        if tok in CONFIRM_NO_SET:
            return "no", 0.98

    # Fuzzy matching against canonical sets
    best_yes, yes_score, _ = process.extractOne(clean, list(CONFIRM_YES_SET), scorer=fuzz.partial_ratio) or (None, 0, None)
    best_no, no_score, _ = process.extractOne(clean, list(CONFIRM_NO_SET), scorer=fuzz.partial_ratio) or (None, 0, None)

    if yes_score >= 80 and yes_score > no_score:
        return "yes", round(yes_score / 100.0, 2)
    if no_score >= 80 and no_score > yes_score:
        return "no", round(no_score / 100.0, 2)

    return None, 0.0


def normalize_name(text: str) -> Tuple[str, float, bool]:
    """
    Extracts learner's spoken name by stripping polite filler preambles.
    Returns (cleaned_name, confidence, needs_confirmation).
    """
    if not text or not text.strip():
        return "Learner", 0.0, True

    raw = text.strip()

    # Strip multilingual framing phrases
    fillers = [
        r"^(my name is|i am|call me|myself)\s+",
        r"^(mera naam|naam hai|main hoon|hum)\s+",
        r"^(nanna hesaru|nan hesaru|nanu|nannannu)\s+",
        r"^(en peyar|enoda peru|naan)\s+",
    ]
    cleaned = raw
    for pattern in fillers:
        cleaned = re.sub(pattern, "", cleaned, flags=re.IGNORECASE).strip()

    # Post-clean trailing noise words
    trailing_fillers = [r"\s+(hai|antha|endru|aagidhe)$"]
    for pattern in trailing_fillers:
        cleaned = re.sub(pattern, "", cleaned, flags=re.IGNORECASE).strip()

    # Take first 1-3 words as candidate name
    words = cleaned.split()
    if not words:
        return "Learner", 0.3, True

    candidate = " ".join(words[:3]).title()
    confidence = 0.88 if len(words) <= 2 else 0.72
    needs_confirm = confidence < CONFIDENCE_THRESHOLD

    return candidate, confidence, needs_confirm


def classify_context_tag(text: str) -> Tuple[str, float]:
    """
    Maps occupational and daily routine utterances into one of:
    WORK, MARKET, FAMILY, HEALTH. Defaults to WORK.
    """
    if not text:
        return "WORK", 0.5

    clean = text.lower()
    best_tag = "WORK"
    highest_score = 0.0

    for tag, keywords in CONTEXT_KEYWORDS.items():
        # Exact keyword substring match
        for kw in keywords:
            if kw in clean:
                return tag, 0.95

        # Fuzzy matching against keyword cluster
        match, score, _ = process.extractOne(clean, keywords, scorer=fuzz.partial_ratio) or (None, 0, None)
        if score > highest_score:
            highest_score = score
            best_tag = tag

    confidence = round(highest_score / 100.0, 2) if highest_score > 0 else 0.5
    return best_tag, confidence


def classify_target_tracks(text: str) -> Tuple[List[str], float]:
    """
    Identifies desired tracks: READING_WRITING, NUMERACY, DIGITAL_PHONE.
    Returns (matched_tracks, confidence).
    """
    if not text:
        return ["READING_WRITING", "NUMERACY"], 0.6

    clean = text.lower()
    selected: Set[str] = set()

    for track, keywords in TRACK_KEYWORDS.items():
        for kw in keywords:
            if kw in clean:
                selected.add(track)
                break
        if track not in selected:
            match, score, _ = process.extractOne(clean, keywords, scorer=fuzz.partial_ratio) or (None, 0, None)
            if score >= 75:
                selected.add(track)

    if not selected:
        # Default all three foundational tracks
        return ["READING_WRITING", "NUMERACY"], 0.65

    return list(selected), 0.90


def parse_baseline_literacy(text: str) -> Dict[str, Any]:
    """
    Parses baseline indicators: signature readiness and schooling level.
    """
    if not text:
        return {
            "can_sign": False,
            "schooling_level": "none",
            "reading_comfort": "beginner",
        }

    clean = text.lower()

    # Signature readiness
    sign_affirmative = ["sign", "signature", "दस्तखत", "हस्ताक्षर", "ಸಹಿ", "ಕೈಯೊಪ್ಪ", "yes", "हाँ", "ಹೌದು", "ஆம்"]
    can_sign = any(term in clean for term in sign_affirmative) and not any(neg in clean for neg in ["no", "nahi", "illa", "illai"])

    # Schooling level
    if any(k in clean for k in ["never", "never went", "कभी नहीं", "ಹೋಗಿಲ್ಲ", "போகவில்லை", "zero", "illai"]):
        schooling = "none"
    elif any(k in clean for k in ["5th", "primary", "fifth", "पांचवीं", "ಐದನೇ", "ஐந்தாம்"]):
        schooling = "primary"
    elif any(k in clean for k in ["8th", "middle", "दसवीं", "10th", "school"]):
        schooling = "middle"
    else:
        schooling = "minimal"

    return {
        "can_sign": can_sign,
        "schooling_level": schooling,
        "reading_comfort": "beginner",
    }
