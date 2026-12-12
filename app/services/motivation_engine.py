"""Age- and Context-Aware Motivation Engine (Section 5.4.3)."""

from typing import Any, Dict, List
from sqlalchemy.orm import Session

from app.models import LearnerProfileModel
from app.models_tracker import MotivationTemplateModel
from app.services.dialogue_fsm import get_motivational_vignette


# Interactive mini-practice cards mapped by age_cohort
PRACTICE_CARDS_BY_COHORT: Dict[str, List[Dict[str, Any]]] = {
    "56+": [
        {
            "card_id": "senior_phone_dial",
            "practice_type": "PHONE_DIAL",
            "title": "Dial Grandchild's Phone Number",
            "context_tag": "FAMILY",
            "prompt": "Tap the digits 9 - 8 - 4 - 5 - 0 to practice dialing your family!",
            "target_sequence": "98450",
            "icon": "📞",
        },
        {
            "card_id": "senior_bus_route",
            "practice_type": "BUS_ROUTE",
            "title": "Read Bus Route Number",
            "context_tag": "HEALTH",
            "prompt": "Find Bus 204 to the Health Clinic. Tap the matching bus board!",
            "target_sequence": "204",
            "options": ["108", "204", "315", "402"],
            "icon": "🚌",
        },
        {
            "card_id": "senior_medicine_dose",
            "practice_type": "MEDICINE_DOSE",
            "title": "Check Medicine Dosage",
            "context_tag": "HEALTH",
            "prompt": "The label says 1 tablet in the Morning & 1 at Night (1 - 0 - 1). How many tablets today?",
            "target_sequence": "2",
            "options": ["1", "2", "3"],
            "icon": "💊",
        },
    ],
    "36-55": [
        {
            "card_id": "worker_currency_count",
            "practice_type": "CURRENCY_COUNT",
            "title": "Count Market Currency Notes",
            "context_tag": "MARKET",
            "prompt": "Tap notes to make ₹650 for your vegetable sale: ₹500 + ₹100 + ₹50.",
            "target_amount": 650,
            "denominations": [50, 100, 500],
            "icon": "💵",
        },
        {
            "card_id": "worker_market_change",
            "practice_type": "MARKET_CHANGE",
            "title": "Calculate Market Change",
            "context_tag": "WORK",
            "prompt": "A buyer gives ₹500 for ₹350 worth of produce. How much change do you return?",
            "target_sequence": "150",
            "options": ["100", "150", "200", "250"],
            "icon": "⚖️",
        },
    ],
    "18-35": [
        {
            "card_id": "youth_upi_safety",
            "practice_type": "UPI_SAFETY",
            "title": "Safe UPI Payment Check",
            "context_tag": "WORK",
            "prompt": "To RECEIVE ₹500 on UPI, should you enter your secret UPI PIN?",
            "target_sequence": "NO",
            "options": ["NO - Never enter PIN to receive money", "YES - Enter PIN"],
            "icon": "📱",
        },
        {
            "card_id": "youth_bank_signature",
            "practice_type": "SIGNATURE_PRACTICE",
            "title": "Bank Form Signature Practice",
            "context_tag": "WORK",
            "prompt": "Practice tracing your full name cleanly inside the bank signature box.",
            "target_sequence": "SIGN",
            "icon": "✍️",
        },
    ],
}


def get_personalized_motivation(db: Session, profile_id: str) -> Dict[str, Any]:
    """Returns age- and context-matched motivational vignette + interactive mini-practice cards."""
    profile = db.query(LearnerProfileModel).filter(LearnerProfileModel.id == profile_id).first()
    if not profile:
        cohort = "36-55"
        context_tag = "WORK"
        lang = "en"
        name = "Friend"
    else:
        cohort = profile.age_cohort or "36-55"
        context_tag = profile.life_context or "WORK"
        lang = profile.primary_language or "en"
        name = profile.name

    # First check DB MOTIVATION_TEMPLATES
    db_templates = (
        db.query(MotivationTemplateModel)
        .filter(
            MotivationTemplateModel.age_cohort == cohort,
            MotivationTemplateModel.language == lang,
        )
        .all()
    )

    vignette_text = get_motivational_vignette(cohort, context_tag, lang=lang)
    cards = PRACTICE_CARDS_BY_COHORT.get(cohort, PRACTICE_CARDS_BY_COHORT["36-55"])

    return {
        "profile_id": profile_id,
        "learner_name": name,
        "age_cohort": cohort,
        "context_tag": context_tag,
        "language": lang,
        "vignette_text": vignette_text,
        "templates": [
            {
                "template_id": t.template_id,
                "title": t.title,
                "context_tag": t.context_tag,
                "prompt_text": t.prompt_text,
                "practice_type": t.practice_type,
                "audio_asset_url": t.audio_asset_url,
            }
            for t in db_templates
        ],
        "practice_cards": cards,
    }
