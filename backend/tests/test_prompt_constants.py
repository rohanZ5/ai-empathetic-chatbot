import pytest

from prompt_constants import REFUSAL_SENTENCE, contains_refusal_sentence


@pytest.mark.parametrize("reply", [
    REFUSAL_SENTENCE + " How are you feeling today?",
    "I'm here to support your emotional well-being, so I can't help with that. Is something on your mind?",
    "I’m here to support your emotional well-being, so I can’t help with that.",       # curly apostrophes
    "I'M HERE TO SUPPORT YOUR EMOTIONAL WELL-BEING,  SO I CAN'T HELP WITH THAT.",      # case and spacing
])
def test_refusal_detected(reply):
    assert contains_refusal_sentence(reply)


@pytest.mark.parametrize("reply", [
    "",
    None,
    "The capital of France is Paris.",
    "I must respectfully decline your request for code.",   # a refusal, but not the agreed sentence
    "I'm here to support you. That sounds really hard.",
])
def test_refusal_not_detected(reply):
    assert not contains_refusal_sentence(reply)
