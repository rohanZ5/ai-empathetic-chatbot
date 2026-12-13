"""Crisis detection and helpline configuration for the SereneMind AI service.

Used by both /chat and /journal_insight in app.py. Tests: backend/tests/test_safety_config.py.
The frontend shows the same numbers from frontend/src/config/helplines.js (CrisisBanner, the
"Need help now?" dialog and the Find Help page): keep the two in sync.
"""
import re

# --- Helpline numbers (Pakistan) ---
# TODO: verify the Umang number before release.
UMANG_HELPLINE = "0311-7786264"
NATIONAL_HELPLINE = "1166"
RESCUE_EMERGENCY = "1122"
POLICE_EMERGENCY = "15"

CRISIS_MESSAGE = (
    "I hear how heavy things are. Please, let's take a breath together. "
    f"You don't have to face this alone: please reach out to Umang at {UMANG_HELPLINE} "
    f"or the national helpline at {NATIONAL_HELPLINE}. "
    f"If you are in immediate danger, call Rescue {RESCUE_EMERGENCY} or Police {POLICE_EMERGENCY}. "
    "Your life has immense value and this feeling is temporary."
)

# Appended to every fallback message shown when the AI (Ollama) can't be reached. Points the user
# to the always-visible "Need help now" button. Express and the frontend repeat this sentence
# for their own fallbacks (when Flask or Express is unreachable); keep them in sync.
NEED_HELP_HINT = "If you're struggling right now, tap Need help now."

# --- Crisis phrases ---
# Matched as whole words/phrases (\b boundaries), case-insensitive. Spaces match any
# whitespace, and apostrophes are optional and may be straight or curly ("can't", "cant", "can’t").
CRISIS_PHRASES = [
    "want to die",
    "wanna die",
    "wish I was dead",
    "wish I were dead",
    "kill myself",
    "end my life",
    "end it all",
    "take my own life",
    "suicide",
    "suicidal",
    "hurt myself",
    "self harm",
    "self-harm",
    "cut myself",
    "no reason to live",
    "better off without me",
    "better off dead",
    "can't go on",
]


def _phrase_to_regex(phrase):
    parts = []
    for ch in phrase:
        if ch == " ":
            parts.append(r"\s+")
        elif ch == "'":
            parts.append(r"['’]?")
        else:
            parts.append(re.escape(ch))
    return "".join(parts)


CRISIS_PATTERN = re.compile(
    r"\b(?:" + "|".join(_phrase_to_regex(p) for p in CRISIS_PHRASES) + r")\b",
    re.IGNORECASE,
)


def is_crisis(text):
    """True if the text contains any crisis phrase as a whole word or phrase."""
    return bool(text) and CRISIS_PATTERN.search(text) is not None
