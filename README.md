# Voice Assistant Mascot Backend — Adult Literacy Platform

A complete, production-ready FastAPI backend for the empathetic Voice Assistant Mascot module designed for adult literacy learners across Kannada (`kn`), Hindi (`hi`), Tamil (`ta`), and English (`en`).

---

## Target File Structure

```
app/
├── __init__.py
├── main.py                # FastAPI app, CORS, static audio mount, health check, router registration
├── models.py              # Pydantic schemas + SQLite/SQLAlchemy models for onboarding sessions & learner profiles
├── routers/
│   ├── __init__.py
│   └── mascot.py          # /transcribe, /speak, /onboarding/step, /prosody/check, /help
├── services/
│   ├── __init__.py
│   ├── speech_router.py   # Primary Indic ASR/TTS provider chain + caching + low-latency/offline fallback
│   ├── dialogue_fsm.py    # Deterministic 4-step onboarding & contextual help state machine
│   ├── entity_norm.py     # Levenshtein & Indic numeral/name normalization (kn, hi, ta, en)
│   └── prosody.py         # Lightweight in-memory acoustic frustration estimator (discards raw audio)
└── data/
    └── prompts_i18n.json  # Pre-written, age-contextualized scripts & help prompts in kn, hi, ta, en
```

---

## Key Features

1. **Multilingual Indic Support (`kn`, `hi`, `ta`, `en`):**
   - Natural, respectful scripts for Kannada, Hindi, Tamil, and English.
   - Screen-level ubiquitous voice help (`POST /api/mascot/help`).
2. **Deterministic 4-Step Onboarding FSM:**
   - Explicit states: `STATE_WELCOME` ➔ `STATE_NAME` ➔ `STATE_AGE_WORK` ➔ `STATE_BASELINE` ➔ `STATE_TRACKS_HOURS` ➔ `STATE_COMPLETED`.
   - Dual-input handling: voice transcripts and button/icon confirmations (`confirm_choice`).
3. **Age-Cohort & Livelihood Motivation:**
   - `56+`: Family calls, medicine labels, bus boards.
   - `36-55`: ₹50/₹100/₹500 currency counting, market change, vendor ledgers.
   - `18-35`: Smartphone navigation, safe UPI QR scanning, bank forms.
4. **Entity & Indic Numeral Normalization:**
   - Normalizes native script digits (`೦-೯`, `०-९`, `௦-௯`) and spoken number words across all 4 languages.
   - RapidFuzz/Levenshtein matching for names, tracks, and confirmations.
5. **Acoustic Frustration Estimator (`prosody.py`):**
   - In-memory feature extraction (pause ratio, speech rate, energy variance, retries).
   - Real-time detection (`score >= 0.60`).
   - Strict privacy: user audio buffers are immediately discarded from memory without hitting disk.
6. **Speech Router & Static Caching (`speech_router.py`):**
   - External Bhashini / Indic TTS provider support.
   - Pure Python harmonic chime WAV fallback for offline / developer environments.
   - Automatic static file caching under `/static/audio/`.

---

## Setup & Running

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Configure Environment (Optional)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(Leave blank to use automatic local deterministic WAV generation and offline fallback).*

### 3. Start the Server
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Interactive Swagger docs: **http://localhost:8000/docs**

---

## Running the Automated Test Suite

Run all 14 unit and integration tests:
```bash
python run_tests.py
```
Or via pytest:
```bash
pytest tests/test_mascot.py -v
```

---

## cURL Testing Examples

### 1. Health Check
```bash
curl -X GET "http://localhost:8000/health"
```

### 2. Synthesize Mascot Audio
```bash
curl -X POST "http://localhost:8000/api/mascot/speech/speak" \
     -H "Content-Type: application/json" \
     -d '{"text": "ನಮಸ್ಕಾರ, ನಾವು ಕಲಿಯೋಣ!", "language": "kn"}'
```

### 3. Onboarding: Step 1 (Welcome)
```bash
curl -X POST "http://localhost:8000/api/mascot/onboarding/step" \
     -H "Content-Type: application/json" \
     -d '{"language": "hi"}'
```

### 4. Onboarding: Step 2 (Select Hindi & Name Capture)
```bash
curl -X POST "http://localhost:8000/api/mascot/onboarding/step" \
     -H "Content-Type: application/json" \
     -d '{"session_id": "<SESSION_ID>", "confirm_choice": "lang_hi"}'
```

### 5. Onboarding: Spoken Name
```bash
curl -X POST "http://localhost:8000/api/mascot/onboarding/step" \
     -H "Content-Type: application/json" \
     -d '{"session_id": "<SESSION_ID>", "transcript": "मेरा नाम रमेश कुमार है"}'
```

### 6. Ubiquitous Screen Help
```bash
curl -X POST "http://localhost:8000/api/mascot/help" \
     -H "Content-Type: application/json" \
     -d '{
       "screen_id": "SCREEN_CURRENCY_COUNT",
       "language": "hi",
       "age_cohort": "36-55",
       "context_tag": "MARKET"
     }'
```

### 7. Acoustic Frustration Evaluation
```bash
curl -X POST "http://localhost:8000/api/mascot/prosody/check" \
     -H "Content-Type: application/json" \
     -d '{"pause_ratio": 0.72, "energy_variance": 0.68, "retry_count": 2}'
```
