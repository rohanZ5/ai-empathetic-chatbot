# Zero-egress test: SereneMind AI service

**Claim tested:** the AI service (`backend/app.py`: fine-tuned RoBERTa emotion classifier + Llama 3 via a local Ollama) runs with no internet access. The model is never downloaded and the service makes no outbound connections beyond localhost.

**Date:** 6 December 2026
**Environment:** macOS (Darwin 27.2), Python 3.10.13, transformers 5.2.0, torch 2.10.0, Ollama serving `llama3` on localhost:11434
**Script:** [`zero_egress_test.sh`](zero_egress_test.sh) (`bash docs/zero_egress_test.sh` reruns the whole test)

## Method

1. The Flask service was started inside a macOS `sandbox-exec` sandbox with this profile, which blocks **every outbound network connection except to localhost**:
   ```
   (version 1)
   (allow default)
   (deny network-outbound)
   (allow network-outbound (remote ip "localhost:*"))
   (allow network-outbound (remote unix-socket))
   ```
2. `HF_HUB_OFFLINE=1` was set, so the Hugging Face library is also told not to go online. The sandbox blocks the network either way.
3. Flask was started from a temporary folder rather than the project folder, to show that the model path doesn't depend on the working directory.
4. Before starting Flask, a request to huggingface.co was made from inside the same sandbox, plus an unsandboxed control request, to show the sandbox really blocks the internet.
5. One request was sent to each endpoint (`/chat`, `/journal_insight`), then the network sockets held by the Flask processes were listed with `lsof`.

## Results

| Check | Result |
|---|---|
| `curl https://huggingface.co` **inside** sandbox | **Blocked**: no HTTP response, curl exit code 7 ("couldn't connect") |
| `curl https://huggingface.co` outside sandbox (control) | HTTP 200, so the machine itself was online |
| Model load inside sandbox | **Succeeded** from local folder `models/emotion-roberta` |
| `POST /chat` "I'm so nervous about my exam tomorrow" | **Succeeded**: emotions nervousness 0.872, fear 0.820; Llama 3 reply returned |
| `POST /journal_insight` (sample entry, below) | **Succeeded**: emotions gratitude 0.987, sadness 0.875, remorse 0.765, disappointment 0.683, anger 0.666; Llama 3 summary returned |
| Network sockets held by the Flask processes | Only `127.0.0.1:5001 (LISTEN)`; no external connections |

Sample journal entry: *"Today was rough. I argued with my sister and I still feel angry and a bit guilty about what I said. Later a friend called and that really helped, I am grateful for her."*

**Conclusion:** with outbound internet blocked, the AI service loaded its model, classified emotions and generated replies. It needs no network access at runtime.

## Scope and limitations

- Only the Flask AI service ran inside the sandbox. Ollama ran as a separate local process outside it, and Flask reached it over localhost. This test shows that Flask sends nothing off the machine. It does not cover Ollama, although the model it serves (`llama3`) was already stored locally and generation needs no network.
- Not covered: the Express gateway (`auth-backend`, which talks only to localhost MongoDB and Flask) and the frontend. The frontend's "Find Help" page deliberately uses online map services (OpenStreetMap tiles, Nominatim, Overpass).
- `sandbox-exec` is deprecated by Apple but still enforced on this macOS version, as the blocked control request shows.
