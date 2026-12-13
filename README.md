# AI-Driven Empathetic Chatbot for Human Well-being Assistance

**SereneMind** is a private, empathetic well-being companion. A fine-tuned RoBERTa model detects the emotions in what you write, and a local Llama 3 model replies with that emotional context in mind. Around the chat sit a daily journal with AI reflections, a mood dashboard, gamified self-care, and a map for finding professional help in Pakistan.

Everything runs on your own machine. No user text is sent to an outside service (see [Zero-Data Egress](#zero-data-egress)).

> SereneMind is a well-being companion, not a doctor or a crisis service. In an emergency in Pakistan, call Rescue 1122.

## Contents

- [Architecture](#architecture)
- [Features](#features)
- [Zero-Data Egress](#zero-data-egress)
- [Setup](#setup)
- [The emotion model](#the-emotion-model)
- [Evaluation results](#evaluation-results)
- [Running the tests](#running-the-tests)
- [Hardware requirements](#hardware-requirements)
- [Known limitations](#known-limitations)
- [Team](#team)

## Architecture

```mermaid
flowchart LR
    B["React frontend<br/>(Vite, port 5173)"] -->|"REST + JWT"| E["Express API gateway<br/>(port 5002)"]
    E --> M[("MongoDB<br/>port 27017")]
    E -->|"chat & journal text"| F["Flask AI service<br/>(port 5001)"]
    F --> R["Fine-tuned RoBERTa<br/>emotion model (local files)"]
    F -->|"prompt with emotion hints"| O["Ollama: Llama 3 8B<br/>(port 11434)"]
    B -.->|"Find Help map only:<br/>no user text"| OSM["OpenStreetMap<br/>tiles, Nominatim, Overpass"]
```

| Part | Folder | Technology | Role |
|---|---|---|---|
| Frontend | `frontend/` | React 19, Vite 7, React Router 7, Chart.js, Leaflet | User interface |
| API gateway | `auth-backend/` | Node.js, Express 5, Mongoose 9, JWT, bcrypt | Accounts, storage, gamification, security; the only service the browser talks to |
| AI service | `backend/` | Python 3.10, Flask, Hugging Face Transformers, PyTorch | Emotion detection, crisis detection, prompt building, reply post-processing |
| LLM | Ollama | Llama 3 (8B) | Writes the chat replies and journal reflections |
| Database | MongoDB 7 | — | Users, chat messages, journal entries (indexed on `userId + createdAt`; one journal per user per day) |

## Features

- **Empathetic chat.** Each message is classified into the 28 GoEmotions emotions. The detected emotions appear as tags under the reply (lighter "also:" tags for weaker ones), and Llama 3 receives them as hints. The last 6 messages are sent as conversation memory.
- **Journal with a reflection question.** Entries are scored sentence by sentence, so mixed feelings are captured. Llama writes a two-paragraph reflection and ends with a "Something to sit with" question. One entry per day; saving again updates it.
- **Mood dashboard.** A 7-day mood chart from chat and journal emotions, insights, and recent entries.
- **Gamification.** Points, daily streaks, achievements and self-care cards (for example a breathing exercise).
- **Find Help map.** Psychiatrists and emergency hospitals near a Pakistani city or your location (OpenStreetMap), plus one-tap Pakistani helplines.
- **Crisis detection.** Messages and journal entries are checked against a list of crisis phrases (whole words only, so "I studied all night" does not trigger it). On a match, the LLM is skipped and the user sees a support card with Rescue 1122, Police 15, the national helpline 1166 and the Umang helpline.
- **"Need help now?" button.** Always visible (sidebar on desktop, header on mobile). It opens the helplines directly and works even when the AI is offline.
- **Security.** bcrypt (cost 10) password hashing; JWT (7-day expiry) in the `Authorization` header; the user id is taken only from the verified token; identical "Invalid credentials" for unknown email and wrong password; NoSQL-injection protection; request size limits; rate limits on login and register (10 attempts per 15 minutes per IP).

## Zero-Data Egress

User text never leaves the machine:

- The emotion model is loaded from the local `models/emotion-roberta/` folder, and the start script sets `HF_HUB_OFFLINE=1`, so nothing is downloaded at runtime.
- Llama 3 runs locally through Ollama.
- Flask listens on `127.0.0.1` only by default.
- The only outside calls are the Find Help map's (OpenStreetMap tiles, Nominatim and Overpass). They are made by the browser and never include chat or journal text.

This was tested by running the AI service inside a macOS sandbox that blocks all outbound connections except localhost: the model loaded and both AI endpoints worked. See [`docs/zero_egress_test.md`](docs/zero_egress_test.md) and the script [`docs/zero_egress_test.sh`](docs/zero_egress_test.sh).

## Setup

Tested on macOS (Apple Silicon) with Python 3.10.13, Node.js 24.13, MongoDB 7.0 and Ollama.

### 1. Install the prerequisites

- **Python 3.10**
- **Node.js** 20.19 or newer
- **MongoDB** 7, running locally (macOS: `brew tap mongodb/brew && brew install mongodb-community@7.0 && brew services start mongodb-community@7.0`)
- **Ollama** ([ollama.com](https://ollama.com)), then download the model:
  ```bash
  ollama pull llama3
  ```

### 2. Get the code and the emotion model

```bash
git clone <repository-url>
cd <repository-folder>
```

The trained emotion model (about 500 MB) is **not stored in this repository**. Put the `emotion-roberta` folder you received from the project team at `models/emotion-roberta/`, or train it yourself (see [Retraining the model](#retraining-the-model)). The folder must contain:

```
models/emotion-roberta/
├── config.json
├── model.safetensors
├── tokenizer.json
├── tokenizer_config.json
└── threshold.json        # per-emotion decision thresholds
```

### 3. Install the dependencies

```bash
python3.10 -m venv venv
venv/bin/pip install -r backend/requirements.txt
(cd auth-backend && npm install)
(cd frontend && npm install)
```

### 4. Configure

Each service has a `.env.example` file that lists its settings and their defaults. Only the API gateway needs a `.env` file, for its JWT secret:

```bash
cp auth-backend/.env.example auth-backend/.env
# then set JWT_SECRET in auth-backend/.env to a long random value, e.g. the output of:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Optional: copy `backend/.env.example` to `backend/.env` or `frontend/.env.example` to `frontend/.env` to change ports, the Ollama URL, the LLM model or the model folder. Real `.env` files are git-ignored.

### 5. Start

```bash
./start.sh
```

The script checks that everything is in place (Python environment, `node_modules`, the model folder, `JWT_SECRET`, free ports, MongoDB, and Ollama with `llama3` pulled). It then starts the AI service, the API gateway and the frontend, and prints the address to open: **http://localhost:5173**. Logs are written to `logs/`. Press **Ctrl+C** to stop all three.

To start the services by hand instead, use three terminals (MongoDB and Ollama must already be running):

```bash
HF_HUB_OFFLINE=1 venv/bin/python backend/app.py   # AI service, port 5001
cd auth-backend && npm start                      # API gateway, port 5002
cd frontend && npm run dev                        # frontend, port 5173
```

For a production-style frontend build: `cd frontend && npm run build && npm run preview` (serves `dist/` on port 4173).

## The emotion model

The emotion classifier is **RoBERTa-base fine-tuned on GoEmotions** as a multi-label task: sigmoid outputs, binary cross-entropy loss with class weights, 5 epochs, learning rate 2e-5, batch size 16, maximum length 128, seed 42. It was trained on Google Colab with a Tesla T4 GPU. The best epoch and the per-emotion thresholds were chosen on the validation set only; the test set was used once, for the final numbers.

The 28 emotion labels:

> admiration, amusement, anger, annoyance, approval, caring, confusion, curiosity, desire, disappointment, disapproval, disgust, embarrassment, excitement, fear, gratitude, grief, joy, love, nervousness, optimism, pride, realization, relief, remorse, sadness, surprise, neutral

An emotion counts as detected when its score reaches that emotion's own threshold from `threshold.json` (falling back to a global 0.6).

### Retraining the model

The training script is [`training/train_emotion_model.py`](training/train_emotion_model.py). The final model was trained on Google Colab (Tesla T4) with:

```bash
python train_emotion_model.py --epochs 5 --class_weights --out ./models/emotion-roberta
```

Then copy the resulting folder, including `threshold.json`, to `models/emotion-roberta/` at the project root. Setup, all options and the output files are described in [`training/README.md`](training/README.md). The metrics, test report, thresholds and training log of the final model are in [`training/results/`](training/results/).

## Evaluation results

### Emotion classification (GoEmotions test set)

| Model | Macro F1 | Micro F1 | Weighted F1 | Top-1 acc. |
|---|---|---|---|---|
| Llama 3 without training (50 samples) | 0.05 | - | 0.29 | - |
| Pretrained RoBERTa baseline (SamLowe, threshold 0.5) | 0.45 | 0.59 | 0.56 | - |
| Ours, 3 epochs | 0.468 | 0.607 | 0.598 | - |
| Ours, 5 epochs | 0.509 | 0.600 | 0.602 | 63.0% |
| **Ours, 5 epochs + class weights (final)** | **0.525** | **0.600** | **0.602** | **60.3%** |

Final model: exact-match accuracy 39.8%. Trained on Google Colab (Tesla T4), 5 epochs, learning rate 2e-5, batch size 16, max length 128, seed 42; best epoch and per-emotion thresholds chosen on the validation set only.

### End-to-end pipeline (`backend/generate_report.py`, 8 fixed prompts)

| Metric | Result |
|---|---|
| Emotion accuracy (expected label among the detected emotions) | 7/8 (87.5%) |
| Refusal accuracy (declines exactly the off-topic requests) | 8/8 (100%) |
| Average latency per chat request | 2.54 s |

Example conversations, including the crisis handling and the effect of each prompt rule, are in [`docs/qualitative_tests.md`](docs/qualitative_tests.md).

### Performance

Measured on a MacBook Pro M1 Max (32 GB):

| Request | Average |
|---|---|
| Login | 72.5 ms |
| Dashboard | 15.2 ms* |
| Chat reply | 2.34 s |
| Journal reflection | 5.83 s |

\* On a new account. With 300 chat messages and 25 journal entries, the dashboard takes 21.3 ms on average.

## Running the tests

```bash
# Python: crisis detection, reply post-processing, refusal matching, /chat and /journal_insight endpoints (76 tests)
venv/bin/python -m pytest backend/tests -q

# Express: registration, login, protected routes, journal, streaks, chat (54 tests)
cd auth-backend && npm test
```

Neither suite needs MongoDB, Ollama or the model files. The Express tests use an in-memory MongoDB (downloaded once on the first run), and both suites replace the AI parts with stubs. The full pipeline evaluation (`venv/bin/python backend/generate_report.py`) needs the AI service running.

## Hardware requirements

- **Memory:** 16 GB RAM recommended. Llama 3 8B (about 4.7 GB as served by Ollama) and the emotion model run at the same time.
- **Disk:** about 8 GB free: Llama 3 (≈4.7 GB), the emotion model (≈0.5 GB), the Python and Node dependencies (≈1.1 GB, PyTorch is the largest) and MongoDB.
- **Processor:** an Apple Silicon Mac or an NVIDIA GPU makes Llama 3 replies fast (about 2–3 s per chat reply on an M1 Max). A CPU-only machine works but replies are much slower.
- **Training** (optional): a CUDA GPU such as the Tesla T4 on Google Colab.

## Known limitations

- The emotion model knows only the 28 GoEmotions labels, so feelings such as jealousy, loneliness or guilt cannot be detected directly ("I'm happy for her but honestly a bit jealous" is labelled joy only).
- Mixed positive and negative messages can be mislabelled ("I got the job but I'll miss my old team" gives disappointment and sadness, with joy at only 18%). The model was trained on short Reddit comments, which is also why journal entries are scored sentence by sentence.
- The detected emotions are passed to Llama 3 as hints that may be wrong, and the prompt asks it to follow the user's own words. This works in most cases, but Llama 3 (8B) follows the finer style rules only partly: some replies still open with "It sounds like", occasionally guess at causes the user never mentioned, or produce journal reflections shorter than intended.
- Crisis detection is a fixed list of phrases. It is a safety net, not a risk assessment, and it can miss phrasings that are not on the list.
- The helpline numbers should be verified before any real-world use.

## Team

- Muhammad Rohan Zameer
- Muhammad Talha

**Supervisor:** Muhammad Jawad Rafiq

COMSATS University Islamabad, Vehari Campus
