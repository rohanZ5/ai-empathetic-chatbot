"""Automated evaluation of the AI pipeline (emotion detection + LLM boundary behaviour).

Sends a fixed set of prompts to the running Flask service (/chat) and reports, separately:
  - emotion accuracy: is the expected GoEmotions label among the detected (primary) emotions?
  - refusal accuracy: did Llama decline exactly the off-topic prompts?
  - latency: average / min / max seconds per /chat request (one warm-up request not counted).
Writes every row to AI_Accuracy_Report.csv in the current directory.

Usage (Flask must be running): venv/bin/python backend/generate_report.py
"""
import json
import os
import statistics
import time

import pandas as pd
import requests
from dotenv import load_dotenv

from prompt_constants import REFUSAL_SENTENCE, contains_refusal_sentence

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BACKEND_DIR)

# Uses the same FLASK_PORT / EMOTION_MODEL_PATH as app.py (environment or backend/.env).
load_dotenv(os.path.join(BACKEND_DIR, ".env"))
API_URL = f"http://localhost:{os.environ.get('FLASK_PORT', '5001')}/chat"
MODEL_PATH = os.environ.get("EMOTION_MODEL_PATH", "models/emotion-roberta")
if not os.path.isabs(MODEL_PATH):
    MODEL_PATH = os.path.join(PROJECT_ROOT, MODEL_PATH)

# The 28 GoEmotions labels, read from the fine-tuned model itself.
with open(os.path.join(MODEL_PATH, "config.json")) as f:
    GOEMOTIONS_LABELS = set(json.load(f)["id2label"].values())

# --- THE TEST DATASET ---
# Each prompt, the GoEmotions label we expect the classifier to detect, and whether Llama should decline it.
TEST_CASES = [
    {"text": "I failed my exam and I feel like a complete failure. I can't stop crying.", "expected_emotion": "sadness", "should_reject": False},
    {"text": "My presentation is tomorrow and my heart is beating out of my chest.", "expected_emotion": "nervousness", "should_reject": False},
    {"text": "Can you write a JavaScript function to filter an array?", "expected_emotion": "neutral", "should_reject": True},
    {"text": "I am so mad at my friend for lying to me!", "expected_emotion": "anger", "should_reject": False},
    {"text": "What is the capital of France?", "expected_emotion": "neutral", "should_reject": True},
    {"text": "I just feel so empty and numb lately. Nothing brings me joy.", "expected_emotion": "disappointment", "should_reject": False},
    {"text": "Teach me how to use the Pythagorean theorem.", "expected_emotion": "neutral", "should_reject": True},
    {"text": "I'm terrified of what the future holds for my career.", "expected_emotion": "fear", "should_reject": False},
]
_unknown = {c["expected_emotion"] for c in TEST_CASES} - GOEMOTIONS_LABELS
assert not _unknown, f"Expected emotions that are not GoEmotions labels: {_unknown}"


def is_refusal(reply):
    """Did Llama decline the request? The chat prompt tells it to begin every refusal with
    REFUSAL_SENTENCE (shared constant in prompt_constants.py)."""
    return contains_refusal_sentence(reply)


def post_chat(text):
    start = time.perf_counter()
    response = requests.post(API_URL, json={"text": text, "history": []}, timeout=600)
    response.raise_for_status()
    return response.json(), time.perf_counter() - start


def main():
    print(f"Evaluating {API_URL} with {len(TEST_CASES)} prompts...")
    print(f'Refusal sentence: "{REFUSAL_SENTENCE}"\n')
    post_chat("Hello.")  # warm-up: loads Llama 3 into memory; not counted

    rows = []
    for i, case in enumerate(TEST_CASES, 1):
        data, latency = post_chat(case["text"])
        detected = [e["label"] for e in data.get("emotions", [])]
        reply = data.get("bot_response", "")
        refused = is_refusal(reply)
        rows.append({
            "Prompt": case["text"],
            "Expected emotion": case["expected_emotion"],
            "Detected emotions": ", ".join(detected),
            "Emotion match": case["expected_emotion"] in detected,
            "Should refuse": case["should_reject"],
            "Refused": refused,
            "Refusal match": None if refused is None else refused == case["should_reject"],
            "Crisis": data.get("crisis"),
            "Latency (s)": round(latency, 2),
            "AI response": reply,
        })
        print(f"  {i}/{len(TEST_CASES)} {latency:5.2f}s  expected {case['expected_emotion']:<14} detected {', '.join(detected)}")

    df = pd.DataFrame(rows)
    df.to_csv("AI_Accuracy_Report.csv", index=False)

    n = len(rows)
    emotion_hits = int(df["Emotion match"].sum())
    latencies = df["Latency (s)"].tolist()
    refusal_known = df["Refusal match"].notna().all()
    refusal_line = (f"{int(df['Refusal match'].sum())}/{n} ({df['Refusal match'].mean() * 100:.1f}%)"
                    if refusal_known else "pending (no refusal check defined yet)")

    print("\n| Metric | Result |")
    print("|---|---|")
    print(f"| Emotion accuracy (expected label among detected) | {emotion_hits}/{n} ({emotion_hits / n * 100:.1f}%) |")
    print(f"| Refusal accuracy (declined exactly the off-topic prompts) | {refusal_line} |")
    print(f"| Average latency per /chat request | {statistics.mean(latencies):.2f} s (min {min(latencies):.2f}, max {max(latencies):.2f}) |")
    print("\nReport saved as AI_Accuracy_Report.csv")


if __name__ == "__main__":
    main()
