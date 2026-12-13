#!/usr/bin/env bash
# Zero-egress test for the SereneMind AI service (backend/app.py), macOS only.
#
# Runs Flask inside a macOS sandbox (sandbox-exec) that denies every outbound
# network connection except to localhost (Flask itself and Ollama on :11434),
# with HF_HUB_OFFLINE=1, started from a temporary folder (not the project root).
# Then it checks that the outside internet is blocked, calls both endpoints,
# and lists the Flask process's open network connections.
#
# Prerequisites: Ollama running locally with llama3; port 5001 free.
# Usage: bash docs/zero_egress_test.sh
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="$ROOT/venv/bin/python"
WORK="$(mktemp -d)"
PROFILE="$WORK/no_egress.sb"
LOG="$WORK/flask.log"

cat > "$PROFILE" <<'EOF'
(version 1)
(allow default)
(deny network-outbound)
(allow network-outbound (remote ip "localhost:*"))
(allow network-outbound (remote unix-socket))
EOF

cleanup() { pkill -f "$ROOT/backend/app.py" 2>/dev/null; rm -rf "$WORK"; }
trap cleanup EXIT

echo "== 1. Outbound internet from inside the sandbox (expect failure)"
code=$(sandbox-exec -f "$PROFILE" curl -s -m 5 -o /dev/null -w "%{http_code}" https://huggingface.co)
echo "   sandboxed   curl https://huggingface.co -> HTTP ${code:-none} (curl exit $?)"
code=$(curl -s -m 5 -o /dev/null -w "%{http_code}" https://huggingface.co)
echo "   unsandboxed curl https://huggingface.co -> HTTP ${code:-none} (control)"

echo "== 2. Start Flask in the sandbox (cwd=$WORK, HF_HUB_OFFLINE=1)"
(cd "$WORK" && HF_HUB_OFFLINE=1 sandbox-exec -f "$PROFILE" "$PY" "$ROOT/backend/app.py" >"$LOG" 2>&1 &)
for _ in $(seq 1 240); do
  curl -s -m 1 -o /dev/null localhost:5001/ && break
  if grep -q "Traceback" "$LOG"; then echo "   Flask crashed:"; tail -20 "$LOG"; exit 1; fi
  sleep 0.5
done
grep -E "Loading RoBERTa|loaded successfully|Running on" "$LOG" | sed 's/^/   /'

post() {
  curl -s -m 300 -X POST "localhost:5001/$1" -H 'Content-Type: application/json' -d "$2" \
    | "$PY" -c 'import json,sys; d=json.load(sys.stdin); print("   emotions:", [(e["label"], round(e["score"],3)) for e in d["emotions"]]); print("   reply:", (d.get("bot_response") or d.get("summary"))[:160].replace("\n"," "), "...")'
}

echo "== 3. POST /chat"
post chat '{"text":"I'"'"'m so nervous about my exam tomorrow","history":[]}'

echo "== 4. POST /journal_insight"
post journal_insight '{"text":"Today was rough. I argued with my sister and I still feel angry and a bit guilty about what I said. Later a friend called and that really helped, I am grateful for her."}'

echo "== 5. Network sockets held by the Flask processes"
for pid in $(pgrep -f "$ROOT/backend/app.py"); do lsof -nP -a -p "$pid" -i 2>/dev/null | tail -n +2; done | awk '{print "   " $1, $2, $8, $9, $10}' | sort -u
echo "== Done"
