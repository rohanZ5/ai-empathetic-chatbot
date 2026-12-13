"""Post-processing of LLM chat replies (pure text functions, no model needed).
Tests: backend/tests/test_reply_postprocess.py.
"""
import re

# One sentence: optional leading whitespace, then text up to sentence-ending punctuation
# (plus closing quotes/brackets) that is followed by whitespace or the end. "3.5" or "e.g.x"
# don't end a sentence because no whitespace follows the dot.
_SENTENCE = re.compile(r'\s*.+?(?:[.!?]+["\'”’)\]]*(?=\s|$)|$)', re.DOTALL)
_ENDING = re.compile(r'([.!?]+)["\'”’)\]]*$')


def _is_question(sentence):
    ending = _ENDING.search(sentence.rstrip())
    return bool(ending) and '?' in ending.group(1)


def trim_to_first_question(text):
    """Chat replies may contain at most one question. Keep every non-question sentence and the
    FIRST question sentence; remove only later question sentences. Replies with zero or one
    question are returned unchanged."""
    if not text or text.count('?') <= 1:
        return text

    kept, seen_question, dropped = [], False, False
    for match in _SENTENCE.finditer(text):
        sentence = match.group(0)
        if not sentence.strip():
            continue
        if _is_question(sentence):
            if seen_question:
                # Drop the sentence but keep its leading whitespace (e.g. a paragraph break).
                kept.append(sentence[:len(sentence) - len(sentence.lstrip())])
                dropped = True
                continue
            seen_question = True
        kept.append(sentence)

    if not dropped:
        return text
    result = "".join(kept)
    result = re.sub(r'[ \t]*\n[ \t]*', '\n', result)   # no stray spaces around line breaks
    result = re.sub(r'\n{3,}', '\n\n', result)         # at most one blank line
    result = re.sub(r'[ \t]{2,}', ' ', result)         # collapse gaps left by dropped sentences
    return result.strip()


# A percentage alone in parentheses, e.g. "(88%)", "(88 %)", "( 88.5% )", with the space before it.
_PAREN_PERCENT = re.compile(r'[ \t]*\(\s*\d{1,3}(?:[.,]\d+)?\s*%\s*\)')


def strip_percentages(text):
    """Remove parenthesised percentages that Llama sometimes copies from the emotion hints
    ("You seemed curious (88%) about..." -> "You seemed curious about..."), despite the prompt rule.
    Text inside parentheses with anything besides a percentage is left alone."""
    if not text:
        return text
    cleaned, removed = _PAREN_PERCENT.subn('', text)
    if not removed:
        return text  # leave replies without a percentage exactly as they are
    return re.sub(r'[ \t]{2,}', ' ', cleaned).strip()
