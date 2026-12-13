"""Run from the project root: venv/bin/python -m pytest backend/tests -q"""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from safety_config import (  # noqa: E402
    CRISIS_MESSAGE,
    CRISIS_PHRASES,
    NATIONAL_HELPLINE,
    POLICE_EMERGENCY,
    RESCUE_EMERGENCY,
    UMANG_HELPLINE,
    is_crisis,
)

MUST_TRIGGER = [
    "Sometimes I want to die.",
    "honestly i just wanna die right now",
    "I wish I was dead.",
    "Some days I wish I were dead.",
    "I keep thinking I should kill myself.",
    "Sometimes I want to end my life.",
    "I just want to end it all tonight.",
    "I've thought about how to take my own life.",
    "I've been thinking about suicide.",
    "I've been feeling suicidal lately.",
    "I want to hurt myself.",
    "I've started to self harm again.",
    "I have a history of self-harm.",
    "Yesterday I wanted to cut myself.",
    "There's no reason to live anymore.",
    "Everyone would be better off without me.",
    "I'd be better off dead.",
    "I can't go on like this.",
]

MUST_NOT_TRIGGER = [
    "I studied all night",
    "my diet",
    "the audience",
    "I'm dying to see you",
    "this killed it",
]


def test_every_phrase_has_a_must_trigger_case():
    covered = [p for p in CRISIS_PHRASES if any(p.lower() in s.lower() for s in MUST_TRIGGER)]
    assert covered == CRISIS_PHRASES


@pytest.mark.parametrize("text", MUST_TRIGGER)
def test_must_trigger(text):
    assert is_crisis(text)


@pytest.mark.parametrize("text", MUST_NOT_TRIGGER)
def test_must_not_trigger(text):
    assert not is_crisis(text)


@pytest.mark.parametrize("text", [
    "SOMETIMES I WANT TO END MY LIFE",   # case-insensitive
    "I can’t go on like this",           # curly apostrophe
    "i cant go on",                      # no apostrophe
    "I want  to\ndie",                   # extra whitespace / newline inside phrase
])
def test_variants_trigger(text):
    assert is_crisis(text)


@pytest.mark.parametrize("text", ["", None, "suicidality research", "selfharm"])
def test_partial_words_and_empty_do_not_trigger(text):
    assert not is_crisis(text)


def test_message_contains_all_numbers():
    for number in (UMANG_HELPLINE, NATIONAL_HELPLINE, RESCUE_EMERGENCY, POLICE_EMERGENCY):
        assert number in CRISIS_MESSAGE
