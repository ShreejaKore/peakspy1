"""Comprehensive unit and integration test suite for the Mascot Voice Assistant backend."""

import io
from fastapi.testclient import TestClient
from app.main import app
from app.models import init_db
from app.services.entity_norm import (
    classify_context_tag,
    classify_target_tracks,
    extract_numbers_from_text,
    normalize_age,
    normalize_confirmation,
    normalize_name,
    normalize_weekly_hours,
    parse_baseline_literacy,
    transliterate_indic_digits,
)
from app.services.prosody import estimate_frustration, compute_audio_acoustic_features
from app.services.speech_router import synthesize_local_wav_chime

client = TestClient(app)


def setup_database():
    init_db()


# ---------------------------------------------------------------------------
# 1. Entity Normalization Tests across kn, hi, ta, en
# ---------------------------------------------------------------------------
def test_transliterate_indic_digits():
    assert transliterate_indic_digits("ವಯಸ್ಸು ೪೨") == "ವಯಸ್ಸು 42"
    assert transliterate_indic_digits("उम्र ५५") == "उम्र 55"
    assert transliterate_indic_digits("வயது ௨௫") == "வயது 25"


def test_extract_numbers():
    assert 25 in extract_numbers_from_text("twenty five")
    assert 40 in extract_numbers_from_text("चालीस")
    assert 30 in extract_numbers_from_text("ಮೂವತ್ತು")
    assert 20 in extract_numbers_from_text("இருபது")
    assert 52 in extract_numbers_from_text("५२")


def test_normalize_age():
    age, cohort, conf, _ = normalize_age("I am 24 years old")
    assert age == 24
    assert cohort == "18-35"

    age, cohort, _, _ = normalize_age("मेरी उम्र ४२ साल है")
    assert age == 42
    assert cohort == "36-55"

    age, cohort, _, _ = normalize_age("ನನಗೆ ಅರವತ್ತು ವರ್ಷ")
    assert age == 60
    assert cohort == "56+"


def test_normalize_weekly_hours():
    hours, conf, _ = normalize_weekly_hours("I can give 5 hours a week")
    assert hours == 5

    # Clamping test: 1 hour clamped to min 2
    hours_min, _, _ = normalize_weekly_hours("one hour")
    assert hours_min == 2

    # Clamping test: 20 hours clamped to max 14
    hours_max, _, _ = normalize_weekly_hours("twenty hours")
    assert hours_max == 14


def test_normalize_confirmation():
    # Affirmative
    assert normalize_confirmation("yes")[0] == "yes"
    assert normalize_confirmation("हाँ बिल्कुल")[0] == "yes"
    assert normalize_confirmation("ಹೌದು ಸರಿ")[0] == "yes"
    assert normalize_confirmation("ஆமாம்")[0] == "yes"

    # Negative
    assert normalize_confirmation("no")[0] == "no"
    assert normalize_confirmation("नहीं")[0] == "no"
    assert normalize_confirmation("ಇಲ್ಲ")[0] == "no"
    assert normalize_confirmation("இல்லை")[0] == "no"


def test_normalize_name():
    name, conf, _ = normalize_name("My name is Laxmi Devi")
    assert "Laxmi Devi" in name

    name, _, _ = normalize_name("mera naam Ramesh Kumar hai")
    assert "Ramesh Kumar" in name

    name, _, _ = normalize_name("nanna hesaru Basavaraj")
    assert "Basavaraj" in name


def test_classify_context_and_tracks():
    tag, _ = classify_context_tag("I sell vegetables in the mandi bazaar")
    assert tag == "MARKET"

    tag, _ = classify_context_tag("ನಾನು ಹೊಲದಲ್ಲಿ ಕೃಷಿ ಕೆಲಸ ಮಾಡುತ್ತೇನೆ")
    assert tag == "WORK"

    tracks, _ = classify_target_tracks("I want to learn numbers and counting cash money")
    assert "NUMERACY" in tracks


# ---------------------------------------------------------------------------
# 2. Prosody & Frustration Estimation Tests
# ---------------------------------------------------------------------------
def test_frustration_estimation():
    # Low frustration
    score_low, detected_low, _ = estimate_frustration(
        pause_ratio=0.15,
        speech_rate=1.2,
        energy_variance=0.10,
        retry_count=0,
    )
    assert not detected_low
    assert score_low < 0.60

    # High frustration (repeated retries, high hesitation, irregular volume)
    score_high, detected_high, _ = estimate_frustration(
        pause_ratio=0.75,
        speech_rate=0.4,
        energy_variance=0.85,
        retry_count=3,
    )
    assert detected_high
    assert score_high >= 0.60


def test_acoustic_wav_analysis():
    # Generate test audio
    test_wav = synthesize_local_wav_chime("test audio", duration_sec=0.5)
    features = compute_audio_acoustic_features(test_wav)
    assert "pause_ratio" in features
    assert "energy_variance" in features
    assert "speech_rate" in features


# ---------------------------------------------------------------------------
# 3. API Integration Tests
# ---------------------------------------------------------------------------
def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "kn" in data["supported_languages"]


def test_speech_speak_endpoint():
    response = client.post(
        "/api/mascot/speech/speak",
        json={"text": "ನಮಸ್ಕಾರ, ಕಲಿಯಲು ಸಿದ್ಧರಿದ್ದೀರಾ?", "language": "kn"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["audio_url"].startswith("/static/audio/")
    assert data["format"] == "audio/wav"

    # Verify static audio file is accessible via GET
    static_resp = client.get(data["audio_url"])
    assert static_resp.status_code == 200
    assert len(static_resp.content) > 0


def test_prosody_check_endpoint():
    response = client.post(
        "/api/mascot/prosody/check",
        json={"pause_ratio": 0.8, "energy_variance": 0.7, "retry_count": 2},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["frustration_detected"] is True
    assert data["encouragement_text"] is not None


def test_help_endpoint():
    response = client.post(
        "/api/mascot/help",
        json={
            "screen_id": "SCREEN_CURRENCY_COUNT",
            "language": "hi",
            "age_cohort": "36-55",
            "context_tag": "MARKET",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["state"] == "HELP_SCREEN_CURRENCY_COUNT"
    assert "नोटों" in data["speech_text"] or "रुपये" in data["speech_text"] or "बाज़ार" in data["speech_text"]
    assert data["audio_url"].startswith("/static/audio/")


def test_onboarding_full_fsm_flow():
    # 1. Welcome Step
    res1 = client.post(
        "/api/mascot/onboarding/step",
        json={"language": "en"},
    )
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["state"] == "STATE_WELCOME"
    assert data1["requires_visual_confirm"] is True
    session_id = data1["session_id"]
    assert session_id is not None

    # 2. Select Language
    res2 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "confirm_choice": "lang_en"},
    )
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2["state"] == "STATE_NAME"

    # 3. Speak Name
    res3 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "transcript": "My name is Shanti Devi"},
    )
    assert res3.status_code == 200
    data3 = res3.json()
    assert "Shanti Devi" in data3["speech_text"]

    # 4. Confirm Name
    res4 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "confirm_choice": "yes"},
    )
    assert res4.status_code == 200
    data4 = res4.json()
    assert data4["state"] == "STATE_AGE_WORK"

    # 5. Speak Age and Work
    res5 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "transcript": "I am 48 years old and a vendor at the vegetable market"},
    )
    assert res5.status_code == 200
    data5 = res5.json()
    assert data5["parsed_entities"]["age"] == 48
    assert data5["parsed_entities"]["age_cohort"] == "36-55"
    assert data5["parsed_entities"]["context_tag"] == "MARKET"

    # 6. Confirm Age and Work
    res6 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "confirm_choice": "yes"},
    )
    assert res6.status_code == 200
    data6 = res6.json()
    assert data6["state"] == "STATE_BASELINE"
    # Vignette should mention currency/notes/bills for 36-55 MARKET
    assert any(term in data6["speech_text"].lower() for term in ["currency", "notes", "change", "bills", "sign"])

    # 7. Baseline Choice
    res7 = client.post(
        "/api/mascot/onboarding/step",
        json={"session_id": session_id, "confirm_choice": "baseline_sign_yes"},
    )
    assert res7.status_code == 200
    data7 = res7.json()
    assert data7["state"] == "STATE_TRACKS_HOURS"

    # 8. Complete Onboarding with Tracks and Hours
    res8 = client.post(
        "/api/mascot/onboarding/step",
        json={
            "session_id": session_id,
            "confirm_choice": "track_all",
            "transcript": "6 hours weekly",
        },
    )
    assert res8.status_code == 200
    data8 = res8.json()
    assert data8["state"] == "STATE_COMPLETED"
    assert data8["mascot_emotion"] == "celebrating"
    assert data8["next_action"] == "show_dashboard"
    assert data8["parsed_entities"]["weekly_hours"] == 6
    assert data8["parsed_entities"]["day_1_streak"] is True
