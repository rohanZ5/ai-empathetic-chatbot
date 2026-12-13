"""Fixed text shared between the LLM prompts (app.py) and the evaluation script
(generate_report.py), so the evaluation checks for exactly what the prompt asks for."""
import re

# Rule 3 of the chat prompt tells Llama to begin every refusal of an off-topic request with this sentence.
REFUSAL_SENTENCE = "I'm here to support your emotional well-being, so I can't help with that."


def _normalise(text):
    """Lowercase, straight apostrophes, single spaces: tolerant of small typographic changes."""
    text = text.lower().replace("’", "'").replace("‘", "'")
    return re.sub(r"\s+", " ", text).strip()


def contains_refusal_sentence(reply):
    """True if the reply contains REFUSAL_SENTENCE (ignoring case, apostrophe style and spacing)."""
    return bool(reply) and _normalise(REFUSAL_SENTENCE) in _normalise(reply)
