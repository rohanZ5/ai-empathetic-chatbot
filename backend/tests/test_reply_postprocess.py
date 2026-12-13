import pytest

from reply_postprocess import trim_to_first_question


@pytest.mark.parametrize("text", [
    "",
    None,
    "No questions here. Just support.",
    "One sentence. Then one question?",
    "A question in the middle? Then a statement.",
])
def test_zero_or_one_question_unchanged(text):
    assert trim_to_first_question(text) == text


@pytest.mark.parametrize("text, expected", [
    # two questions at the end: the later one is removed
    ("It's normal to feel anxious. What worries you most? Is it the exam?",
     "It's normal to feel anxious. What worries you most?"),
    # non-question sentences after a removed question are kept
    ("That's hard. Can you tell me more? What happened next? Take your time.",
     "That's hard. Can you tell me more? Take your time."),
    # early tag question is the one kept; the statement after it stays, the later question goes
    ("You're nervous, aren't you? That's normal. What would help?",
     "You're nervous, aren't you? That's normal."),
    # three questions: only the first survives
    ("Why now? What changed? Who knows? It's okay.",
     "Why now? It's okay."),
    # closing quote after the question mark belongs to the question
    ('You might ask yourself, "What do I need?" Then rest. Could that help?',
     'You might ask yourself, "What do I need?" Then rest.'),
    # "?!" counts as a question ending
    ("Really?! That's a big change. How do you feel about it?",
     "Really?! That's a big change."),
    # a decimal point is not a sentence end
    ("Is 3.5 hours of sleep enough? Maybe not. Could you rest today?",
     "Is 3.5 hours of sleep enough? Maybe not."),
    # paragraph break before a removed question is preserved for the next sentence
    ("First thought. Why now?\n\nSecond paragraph? More here.",
     "First thought. Why now?\n\nMore here."),
])
def test_later_questions_removed(text, expected):
    assert trim_to_first_question(text) == expected


# --- strip_percentages ---
from reply_postprocess import strip_percentages  # noqa: E402


@pytest.mark.parametrize("text, expected", [
    ("You seemed curious (88%) about something.", "You seemed curious about something."),
    ("You seemed curious (88 %) about something.", "You seemed curious about something."),
    ("That sounds like joy ( 95% ).", "That sounds like joy."),
    ("Fear (82.5%) and nervousness (87%) together.", "Fear and nervousness together."),
    ("(88%) You sound tired.", "You sound tired."),
    ("First paragraph (70%).\n\nSecond one.", "First paragraph.\n\nSecond one."),
])
def test_parenthesised_percentages_removed(text, expected):
    assert strip_percentages(text) == expected


@pytest.mark.parametrize("text", [
    "",
    None,
    "No numbers here. Hmm , spacing stays as Llama wrote it.",
    "About 80% of people feel this way before exams.",        # percentage not in parentheses
    "Try the 4-7-8 breathing (about 5 minutes) tonight.",     # parentheses without a percentage
    "Studies (around 60% of students) report stress.",        # parentheses with more than a percentage
])
def test_text_without_parenthesised_percentage_unchanged(text):
    assert strip_percentages(text) == text
