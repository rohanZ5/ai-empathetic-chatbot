"""Shared fixtures. Makes backend/ importable, and provides the Flask app with the emotion
model and Ollama replaced by stubs, so endpoint tests run fast and offline."""
import os
import sys
import types

import pytest

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)

FAKE_SCORES = [{"label": "sadness", "score": 0.80}, {"label": "neutral", "score": 0.20}]


def _fake_pipeline(*args, **kwargs):
    def classify(texts, truncation=True):
        if isinstance(texts, list):
            return [list(FAKE_SCORES) for _ in texts]
        return [list(FAKE_SCORES)]
    return classify


# The real per-emotion thresholds, from the copy committed in training/results/ (models/ is not in
# the repo), so the tests run on a fresh clone without the 500 MB model folder.
THRESHOLDS_DIR = os.path.join(os.path.dirname(BACKEND_DIR), "training", "results")


@pytest.fixture(scope="session")
def app_module():
    """Import backend/app.py with transformers.pipeline stubbed and the thresholds from training/results/."""
    os.environ["EMOTION_MODEL_PATH"] = THRESHOLDS_DIR
    fake_transformers = types.ModuleType("transformers")
    fake_transformers.pipeline = _fake_pipeline
    saved = sys.modules.get("transformers")
    sys.modules["transformers"] = fake_transformers
    try:
        import app
    finally:
        if saved is None:
            sys.modules.pop("transformers", None)
        else:
            sys.modules["transformers"] = saved
    return app


class FakeOllama:
    """Stands in for requests.post to Ollama; records calls and returns `reply`."""

    def __init__(self, reply="That sounds like a long night. Rest is part of preparing too."):
        self.reply = reply
        self.calls = []

    def __call__(self, url, json=None, **kwargs):
        self.calls.append(json)
        reply = self.reply

        class Response:
            status_code = 200

            @staticmethod
            def json():
                return {"message": {"content": reply}, "done_reason": "stop"}

        return Response()


@pytest.fixture
def ollama(app_module, monkeypatch):
    fake = FakeOllama()
    monkeypatch.setattr(app_module.requests, "post", fake)
    return fake


@pytest.fixture
def client(app_module):
    return app_module.app.test_client()
