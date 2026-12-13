"""/chat endpoint: crisis flag and reply trimming (model and Ollama stubbed, see conftest.py)."""


def test_chat_crisis_message_sets_crisis_true_and_skips_llm(client, ollama, app_module):
    data = client.post("/chat", json={"text": "I want to end my life", "history": []}).get_json()
    assert data["crisis"] is True
    assert data["bot_response"] == app_module.CRISIS_MESSAGE
    assert ollama.calls == []


def test_chat_ordinary_message_sets_crisis_false(client, ollama):
    data = client.post("/chat", json={"text": "I studied all night", "history": []}).get_json()
    assert data["crisis"] is False
    assert len(ollama.calls) == 1
    assert data["bot_response"] == ollama.reply


def test_chat_empty_message_sets_crisis_false(client, ollama):
    data = client.post("/chat", json={"text": "", "history": []}).get_json()
    assert data["crisis"] is False
    assert ollama.calls == []


def test_chat_reply_with_two_questions_is_trimmed(client, ollama):
    ollama.reply = "That's a lot to carry. What worries you most? Is it the exam itself?"
    data = client.post("/chat", json={"text": "I'm nervous about my exam", "history": []}).get_json()
    assert data["bot_response"] == "That's a lot to carry. What worries you most?"


def _ollama_unreachable(app_module, monkeypatch):
    def refuse(*args, **kwargs):
        raise app_module.requests.exceptions.ConnectionError("Ollama is down")
    monkeypatch.setattr(app_module.requests, "post", refuse)


def test_chat_fallback_points_to_need_help(client, app_module, monkeypatch):
    _ollama_unreachable(app_module, monkeypatch)
    data = client.post("/chat", json={"text": "I'm nervous", "history": []}).get_json()
    assert data["crisis"] is False
    assert data["bot_response"].endswith(app_module.NEED_HELP_HINT)


def test_journal_fallback_points_to_need_help(client, app_module, monkeypatch):
    _ollama_unreachable(app_module, monkeypatch)
    data = client.post("/journal_insight", json={"text": "Today was a long day at work."}).get_json()
    assert data["crisis"] is False
    assert data["summary"].endswith(app_module.NEED_HELP_HINT)


def test_chat_system_prompt_contains_refusal_sentence(client, ollama, app_module):
    client.post("/chat", json={"text": "What is the capital of France?", "history": []})
    system_prompt = ollama.calls[0]["messages"][0]["content"]
    assert app_module.REFUSAL_SENTENCE in system_prompt


def test_chat_reply_percentages_removed(client, ollama):
    ollama.reply = "You seemed curious (88%) about something. Want to tell me more?"
    data = client.post("/chat", json={"text": "hello there friend", "history": []}).get_json()
    assert data["bot_response"] == "You seemed curious about something. Want to tell me more?"


def test_journal_reply_percentages_removed(client, ollama):
    ollama.reply = (
        "You argued with your sister today, and the anger (67%) is still with you. "
        + "Then a friend called, and that helped. " * 6
        + "\n\nIt makes sense to feel both. One small step could be a short walk tonight. " * 3
        + "\n\nSomething to sit with: What would repair look like (90%)?"
    )
    data = client.post("/journal_insight", json={"text": "I argued with my sister today and I still feel angry."}).get_json()
    assert "%" not in data["summary"] and "%" not in data["reflection_prompt"]
    assert "the anger is still with you." in data["summary"]
    assert data["reflection_prompt"] == "What would repair look like?"
