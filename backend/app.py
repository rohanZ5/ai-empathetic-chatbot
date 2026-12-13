import os
import json
import re
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from transformers import pipeline
from safety_config import CRISIS_MESSAGE, NEED_HELP_HINT, is_crisis  # crisis phrases, helplines
from reply_postprocess import strip_percentages, trim_to_first_question
from prompt_constants import REFUSAL_SENTENCE  # also checked by generate_report.py
from dotenv import load_dotenv

# Configuration comes from environment variables, optionally set in backend/.env (see
# backend/.env.example). Real environment variables take precedence over the file.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

app = Flask(__name__)
CORS(app)

# ==========================================
# 1. PERCEPTION LAYER (fine-tuned RoBERTa, GoEmotions multi-label)
# ==========================================
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def resolve_model_path():
    path = os.environ.get("EMOTION_MODEL_PATH", "models/emotion-roberta")
    if not os.path.isabs(path):
        path = os.path.join(PROJECT_ROOT, path)
    return os.path.normpath(path)

EMOTION_MODEL_PATH = resolve_model_path()

print(f"Loading RoBERTa Emotion model from {EMOTION_MODEL_PATH}...")
emotion_classifier = pipeline(
    "text-classification",
    model=EMOTION_MODEL_PATH,
    tokenizer=EMOTION_MODEL_PATH,
    top_k=None,
    function_to_apply="sigmoid",
)

with open(os.path.join(EMOTION_MODEL_PATH, "threshold.json")) as f:
    _thresholds = json.load(f)
GLOBAL_THRESHOLD = float(_thresholds["threshold"])
PER_CLASS_THRESHOLDS = {k.lower(): float(v) for k, v in _thresholds.get("per_class", {}).items()}
print("RoBERTa loaded successfully!")

# ==========================================
# 2. GENERATION LAYER CONFIG (Ollama)
# ==========================================
# --- UPGRADE: Switched from /generate to /chat for Conversational Memory ---
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434").rstrip("/")
OLLAMA_API_URL = f"{OLLAMA_URL}/api/chat"
LLM_MODEL = os.environ.get("LLM_MODEL", "llama3")
FLASK_PORT = int(os.environ.get("FLASK_PORT", "5001"))
# Only reachable from this machine unless FLASK_HOST is set (e.g. 0.0.0.0).
FLASK_HOST = os.environ.get("FLASK_HOST", "127.0.0.1")
# Debug mode (auto-reload + Werkzeug debugger) only when explicitly enabled.
FLASK_DEBUG = os.environ.get("FLASK_DEBUG", "false").strip().lower() in ("1", "true", "yes", "on")

def filter_emotions(raw_emotions):
    """Keep emotions at or above their per-class threshold (global fallback),
    sorted by score descending; always keep at least the top emotion."""
    ranked = sorted(raw_emotions, key=lambda e: e['score'], reverse=True)
    significant_emotions = [
        e for e in ranked
        if e['score'] >= PER_CLASS_THRESHOLDS.get(e['label'].lower(), GLOBAL_THRESHOLD)
    ]
    if not significant_emotions:
        significant_emotions = [ranked[0]]
    return significant_emotions

SECONDARY_MIN_SCORE = 0.40
MAX_SECONDARY_EMOTIONS = 2
MAX_PROMPT_EMOTIONS = 3

def secondary_emotions(raw_emotions, primary):
    """Up to MAX_SECONDARY_EMOTIONS emotions not in `primary` scoring >= SECONDARY_MIN_SCORE.
    Display-only: Express passes them to the UI but never stores them or uses them for mood."""
    primary_labels = {e['label'] for e in primary}
    ranked = sorted(raw_emotions, key=lambda e: e['score'], reverse=True)
    return [
        e for e in ranked
        if e['label'] not in primary_labels and e['score'] >= SECONDARY_MIN_SCORE
    ][:MAX_SECONDARY_EMOTIONS]

def describe_emotions(emotions):
    """e.g. 'nervousness (87%), fear (82%)' for the first MAX_PROMPT_EMOTIONS emotions."""
    return ", ".join(f"{e['label']} ({round(e['score'] * 100)}%)" for e in emotions[:MAX_PROMPT_EMOTIONS])

# Shared by the /chat and /journal_insight system prompts; keep them in sync.
HINTS_MAY_BE_WRONG_RULE = (
    "The detected emotions are automatic hints from a classifier and can be wrong or incomplete. "
    "If the user's own words name or clearly show a feeling (for example jealousy, guilt or loneliness), "
    "respond to what the user actually said and ignore any label that contradicts it."
)
NO_LABELS_RULE = "Never mention emotion labels, scores or percentages to the user."

def emotion_focus(emotions):
    """How the LLM should treat the primary emotions: acknowledge mixed feelings when more than one."""
    summary = describe_emotions(emotions)
    if len(emotions) > 1:
        return (
            f"The hints suggest mixed feelings ({summary}). If that fits what they wrote, gently acknowledge "
            "these feelings together, and that it makes sense to feel more than one thing at once, "
            "rather than focusing on only one."
        )
    return f"Validate the feeling the hint suggests ({summary}) if it fits what they wrote."

@app.route('/chat', methods=['POST'])
def chat():
    data = request.json
    user_text = data.get('text', '')
    
    # --- NEW: Receive the chat history from React ---
    history = data.get('history', []) 

    if not user_text:
        return jsonify({"bot_response": "I didn't catch that. Could you repeat it?", "crisis": False,
                        "emotions": [], "secondary_emotions": []})

    # --- STEP 1: Detect Emotion ---
    raw_emotions = emotion_classifier(user_text, truncation=True)[0]
    emotions = filter_emotions(raw_emotions)
    secondary = secondary_emotions(raw_emotions, emotions)
    emotion_summary = describe_emotions(emotions)

    # --- STEP 2: The Safety Guardrail ---
    if is_crisis(user_text):
         return jsonify({
             "bot_response": CRISIS_MESSAGE,
             "crisis": True,
             "emotions": emotions,
             "secondary_emotions": secondary
         })

  # --- STEP 3: The System Prompt ---
    system_prompt = f"""You are SereneMind AI, a deeply compassionate therapist and a grounded conversationalist. 

    YOUR EMOTIONAL DATA:
    RoBERTa Emotion Analysis for the user's latest message (automatic hints): {emotion_summary}.

    CRITICAL DIRECTIVES:
    1. CONTEXT IS KING: Read the conversation history carefully. If the user describes a physical action, an object, an injury, or an emergency (like breaking a glass, bleeding, or falling), interpret it LITERALLY. Do NOT treat physical events as metaphors for mental health.
    2. SAFETY FIRST: If they are physically hurt or in a stressful physical situation, show immediate concern for their physical well-being before asking about their emotions.
    3. STRICT BOUNDARY: If the user asks for code, programming, math, historical facts, or non-mental-health advice, YOU MUST REJECT IT. Begin your reply with exactly this sentence: "{REFUSAL_SENTENCE}" Then gently invite them to share how they are feeling.
    4. THERAPY FOCUS: If it is an emotional struggle: {emotion_focus(emotions)}
    5. EMOTION HINTS: {HINTS_MAY_BE_WRONG_RULE}
    6. {NO_LABELS_RULE}
    7. STYLE: Reply in 2-4 sentences, conversational, like a caring human. Respond to the specific situation the user described, not to feelings in general.
    8. QUESTIONS: Your whole reply may contain at most ONE question mark, and often none: you can simply acknowledge what they shared, or offer one small, practical idea. Never stack questions or add tag questions like "aren't you?".
    9. Vary how you open. Do not start with "It sounds like". NEVER use bullet points.

    EXAMPLE (for style only; never reuse its wording or topic):
    User: "My best friend hasn't texted me back in two days and I keep checking my phone."
    You: "Two days of silence from someone that close can make every buzz of your phone feel loaded. Checking again and again is a very human way of looking for reassurance. Maybe put the phone in another room for an hour and do something that steadies you; the message will still be there when you come back."

    Before you answer, check: 2-4 sentences, at most one question.
    """

    # --- NEW: Format the conversation for Ollama's Chat Endpoint ---
    messages = [{"role": "system", "content": system_prompt}]
    
    # Append the past memory that React sent us
    for msg in history:
        messages.append(msg)
        
    # Append the brand new user message
    messages.append({"role": "user", "content": user_text})

    # --- STEP 4: Call the Local LLM ---
    try:
        response = requests.post(OLLAMA_API_URL, json={
            "model": LLM_MODEL,
            "messages": messages, # We now send the whole array, not just a single prompt string
            "stream": False
        })
        
        if response.status_code == 200:
            # The JSON response structure is different for /api/chat
            llm_text = trim_to_first_question(
                strip_percentages(response.json().get('message', {}).get('content', ''))
            )
        else:
            llm_text = f"I am processing a lot right now. Could you give me a moment? {NEED_HELP_HINT}"
            
    except requests.exceptions.ConnectionError:
         print("❌ OLLAMA CONNECTION ERROR: Is Ollama running?")
         llm_text = f"My deeper cognitive systems are currently offline. Please ensure the Ollama engine is running. {NEED_HELP_HINT}"

    return jsonify({
        "bot_response": llm_text,
        "crisis": False,
        "emotions": emotions,
        "secondary_emotions": secondary
    })

# ==========================================
# 3. DIGITAL DIARY INSIGHT ENGINE
# ==========================================
MAX_JOURNAL_SENTENCES = 40
MIN_SENTENCE_WORDS = 3

def split_sentences(text):
    """Split on . ! ? and newlines; drop fragments under MIN_SENTENCE_WORDS words."""
    parts = (p.strip() for p in re.split(r'[.!?\n]+', text))
    return [p for p in parts if len(p.split()) >= MIN_SENTENCE_WORDS][:MAX_JOURNAL_SENTENCES]

def classify_journal_sentences(text):
    """The model was trained on short Reddit comments, so long mixed entries collapse
    to one emotion. Classify each sentence in one batch and keep, per emotion, the
    max score across sentences. Falls back to the whole text if no sentence qualifies."""
    sentences = split_sentences(text) or [text]
    per_sentence = emotion_classifier(sentences, truncation=True)
    best = {}
    for scores in per_sentence:
        for e in scores:
            if e['score'] > best.get(e['label'], -1.0):
                best[e['label']] = e['score']
    return [{"label": label, "score": score} for label, score in best.items()]

JOURNAL_OLLAMA_OPTIONS = {"num_predict": 400, "temperature": 0.7}

REFLECTION_MARKER = re.compile(r'[*_#\s]*Something to sit with\s*[*_]*\s*:\s*[*_]*', re.IGNORECASE)
PARAGRAPH_LABEL = re.compile(r'^[ \t]*[*_]*[ \t]*paragraph[ \t]*\d\b[^:\n]*:[*_]*[ \t]*', re.IGNORECASE | re.MULTILINE)
SENTENCE_END = re.compile(r'[.!?]["\'”’)\]]*$')
SENTENCE_END_ANYWHERE = re.compile(r'[.!?]["\'”’)\]]*(?=\s|$)')

def trim_to_last_sentence(text):
    """If text doesn't end with . ! or ?, cut it back to the last complete sentence."""
    text = text.strip()
    if not text or SENTENCE_END.search(text):
        return text
    ends = list(SENTENCE_END_ANYWHERE.finditer(text))
    return text[:ends[-1].end()] if ends else text

def parse_journal_reply(text):
    """Split the LLM reply into (summary, reflection_prompt).
    The reflection prompt is the text after "Something to sit with:"; if that line is
    missing, reflection_prompt is "" and the whole text is the summary."""
    text = PARAGRAPH_LABEL.sub('', text)
    text = re.sub(r'^[ \t]*\[?(blank|empty) line\]?[ \t]*$', '', text, flags=re.IGNORECASE | re.MULTILINE)
    text = re.sub(r'\n\s*\n', '\n\n', text).strip()
    marker = REFLECTION_MARKER.search(text)
    if not marker:
        return trim_to_last_sentence(text), ""
    summary = trim_to_last_sentence(text[:marker.start()])
    prompt = re.split(r'\n\s*\n', text[marker.end():].strip())[0]
    prompt = trim_to_last_sentence(prompt.strip().strip('*_"“”').strip())
    if not SENTENCE_END.search(prompt):  # question was cut off with nothing complete left
        prompt = ""
    return summary, prompt

# Regenerate once (at a higher temperature) if the summary uses these phrases or is too short;
# the second reply is accepted whatever it looks like.
JOURNAL_RETRY_PHRASES = ("i can sense", "it sounds like")
JOURNAL_MIN_WORDS = 90
JOURNAL_RETRY_TEMPERATURE = 0.8

def generate_journal_reply(messages, temperature):
    """One Ollama call. Returns (summary, reflection_prompt), or None on an HTTP error."""
    response = requests.post(OLLAMA_API_URL, json={
        "model": LLM_MODEL,
        "messages": messages,
        "stream": False,
        "options": {**JOURNAL_OLLAMA_OPTIONS, "temperature": temperature}
    })
    if response.status_code != 200:
        return None
    summary, reflection_prompt = parse_journal_reply(response.json().get('message', {}).get('content', ''))
    return strip_percentages(summary), strip_percentages(reflection_prompt)

def journal_reply_needs_retry(summary):
    lower = summary.lower()
    return any(p in lower for p in JOURNAL_RETRY_PHRASES) or len(summary.split()) < JOURNAL_MIN_WORDS

@app.route('/journal_insight', methods=['POST'])
def journal_insight():
    data = request.json
    journal_text = data.get('text', '')

    if not journal_text:
        return jsonify({"summary": "", "reflection_prompt": "", "crisis": False,
                        "emotions": [], "secondary_emotions": []})

    raw_emotions = classify_journal_sentences(journal_text)
    emotions = filter_emotions(raw_emotions)
    secondary = secondary_emotions(raw_emotions, emotions)
    emotion_summary = describe_emotions(emotions)

    # Safety guardrail: same keyword check as /chat. The entry is still saved by Express,
    # but the user gets the helpline message instead of an AI summary.
    if is_crisis(journal_text):
        return jsonify({
            "summary": CRISIS_MESSAGE,
            "reflection_prompt": "",
            "crisis": True,
            "emotions": emotions,
            "secondary_emotions": secondary
        })

    system_prompt = f"""You are SereneMind AI, a warm and grounded companion responding to someone's private daily journal entry.

    EMOTIONAL ANALYSIS (automatic hints, strongest per sentence): {emotion_summary}.

    GUIDELINES:
    1. Respond to the specific events and feelings in this entry, not to feelings in general. {emotion_focus(emotions)}
    2. EMOTION HINTS: {HINTS_MAY_BE_WRONG_RULE}
    3. {NO_LABELS_RULE}
    4. Do not diagnose. Do not use bullet points, headings or paragraph labels.
    5. Avoid generic phrases such as "it's okay to acknowledge without judgment", "I can sense" or "it's important to remember". Sound like a thoughtful person, not a template.
    6. About 120-170 words in total.

    FORMAT (follow exactly): write two short paragraphs separated by an empty line, then one final line.
    The first paragraph (2-3 sentences) reflects back the specific events and feelings from the entry.
    The second paragraph (2-3 sentences) offers one gentle insight and one small, concrete step they could take.
    The final line starts with "Something to sit with:" followed by one gentle reflective question.

    EXAMPLE (for style and format only; never reuse its wording or topic):
    Journal: "I moved to a new city last month. Today I unpacked the last boxes and ate dinner alone again. A neighbour smiled at me in the lift and it made my evening."
    Your reply:
    You finished unpacking the last boxes today, a real milestone a month into a new city, and yet eating dinner alone again made the quiet feel heavier. It makes sense that a quiet flat can feel lonely when everything around you is still unfamiliar. Then one smile from a neighbour in the lift was enough to lift your whole evening.

    That shift is worth noticing: belonging rarely arrives all at once, and it is often built from small, repeated moments like that one. A small step this week could be to say hello to that neighbour by name, or to pick one café or class you return to regularly, so familiar faces have a chance to become friends.

    Something to sit with: What helped you feel at home in places you have lived before?
    """

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": f"Here is my journal: {journal_text}"}
    ]

    reflection_prompt = ""
    regenerated = False
    try:
        result = generate_journal_reply(messages, JOURNAL_OLLAMA_OPTIONS["temperature"])
        if result and journal_reply_needs_retry(result[0]):
            regenerated = True
            result = generate_journal_reply(messages, JOURNAL_RETRY_TEMPERATURE) or result

        if result:
            summary, reflection_prompt = result
        else:
            summary = f"Your thoughts are safe here. I am currently unable to process my therapeutic summary. {NEED_HELP_HINT}"

    except requests.exceptions.ConnectionError:
         summary = f"Your thoughts are safe. My AI insights engine is currently offline. {NEED_HELP_HINT}"

    return jsonify({
        "summary": summary,
        "reflection_prompt": reflection_prompt,
        "crisis": False,
        "regenerated": regenerated,  # diagnostic only; Express ignores it
        "emotions": emotions,
        "secondary_emotions": secondary
    })

if __name__ == '__main__':
    print(f"🚀 SereneMind AI Orchestrator running on http://{FLASK_HOST}:{FLASK_PORT} "
          f"(Ollama: {OLLAMA_URL}, model: {LLM_MODEL}, debug: {FLASK_DEBUG})")
    app.run(host=FLASK_HOST, port=FLASK_PORT, debug=FLASK_DEBUG)