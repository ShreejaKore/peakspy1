"""Direct test runner executing tests in tests/test_mascot.py."""

import importlib.util
from pathlib import Path
import sys
import traceback

# Ensure current directory is at the front of sys.path
BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

# Load test_mascot directly from file path
test_path = BASE_DIR / "tests" / "test_mascot.py"
spec = importlib.util.spec_from_file_location("test_mascot", str(test_path))
test_mascot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(test_mascot)

def run_all():
    tests = [
        ("Indic Digits Transliteration", test_mascot.test_transliterate_indic_digits),
        ("Extract Numbers across Languages", test_mascot.test_extract_numbers),
        ("Normalize Age & Cohort", test_mascot.test_normalize_age),
        ("Normalize Weekly Hours (2-14)", test_mascot.test_normalize_weekly_hours),
        ("Normalize Affirmation/Negative", test_mascot.test_normalize_confirmation),
        ("Normalize Spoken Name", test_mascot.test_normalize_name),
        ("Classify Context & Tracks", test_mascot.test_classify_context_and_tracks),
        ("Frustration Estimator", test_mascot.test_frustration_estimation),
        ("Acoustic WAV Analysis", test_mascot.test_acoustic_wav_analysis),
        ("API Health Endpoint", test_mascot.test_health_endpoint),
        ("API Speech Speak (WAV/Cache)", test_mascot.test_speech_speak_endpoint),
        ("API Prosody Check", test_mascot.test_prosody_check_endpoint),
        ("API Ubiquitous Help", test_mascot.test_help_endpoint),
        ("API Full Onboarding FSM Flow", test_mascot.test_onboarding_full_fsm_flow),
    ]

    passed = 0
    failed = 0
    print("=" * 60)
    print("RUNNING ADULT LITERACY MASCOT TEST SUITE")
    print("=" * 60)

    for name, test_fn in tests:
        try:
            test_mascot.setup_database()
            test_fn()
            print(f" [PASS] {name}")
            passed += 1
        except Exception as e:
            print(f" [FAIL] {name}: {e}")
            traceback.print_exc()
            failed += 1

    print("=" * 60)
    print(f"Results: {passed} PASSED, {failed} FAILED out of {len(tests)}")
    print("=" * 60)

    if failed > 0:
        exit(1)

if __name__ == "__main__":
    run_all()
