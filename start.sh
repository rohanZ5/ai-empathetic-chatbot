#!/usr/bin/env bash
# Starts the whole app locally (no Docker): Flask AI service, Express API and the React frontend.
#   ./start.sh            then open the URL it prints; press Ctrl+C to stop all three.
# Before starting, it checks that MongoDB and Ollama are running and that the LLM model is pulled.
# Settings come from the environment or the services' .env files (see the .env.example files).
set -u

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
LOG_DIR="$ROOT/logs"

red() { printf '\033[31m%s\033[0m\n' "$*"; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
fail() { red "✗ $*"; exit 1; }
ok() { green "✓ $*"; }

# Value of KEY: environment first, then the given .env file, then the default.
setting() { # $1=KEY $2=.env file $3=default
  local env_value file_value
  env_value="$(printenv "$1" || true)"
  if [ -n "$env_value" ]; then printf '%s' "$env_value"; return; fi
  if [ -f "$2" ]; then
    file_value="$(grep -E "^[[:space:]]*$1=" "$2" | tail -n 1 | cut -d= -f2- | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/")"
    if [ -n "$file_value" ]; then printf '%s' "$file_value"; return; fi
  fi
  printf '%s' "$3"
}

port_open() { # $1=host $2=port
  (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null
}
# A local service may listen on IPv4, IPv6 or both (Vite binds "localhost", which can be ::1 only).
local_port_open() { port_open 127.0.0.1 "$1" || port_open localhost "$1"; }

FLASK_PORT="$(setting FLASK_PORT backend/.env 5001)"
OLLAMA_URL="$(setting OLLAMA_URL backend/.env http://localhost:11434)"
OLLAMA_URL="${OLLAMA_URL%/}"
LLM_MODEL="$(setting LLM_MODEL backend/.env llama3)"
EMOTION_MODEL_PATH="$(setting EMOTION_MODEL_PATH backend/.env models/emotion-roberta)"
API_PORT="$(setting PORT auth-backend/.env 5002)"
MONGO_URI="$(setting MONGO_URI auth-backend/.env mongodb://127.0.0.1:27017/serenemind)"
JWT_SECRET_VALUE="$(setting JWT_SECRET auth-backend/.env '')"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
# Keep the three services pointing at each other when ports are changed.
AI_SERVICE_URL="$(setting AI_SERVICE_URL auth-backend/.env "http://localhost:$FLASK_PORT")"
VITE_API_URL="$(setting VITE_API_URL frontend/.env "http://localhost:$API_PORT/api")"

echo "Checking prerequisites..."
[ -x venv/bin/python ] || fail "Python venv missing. Create it: python3.10 -m venv venv && venv/bin/pip install -r backend/requirements.txt"
[ -d auth-backend/node_modules ] || fail "Express dependencies missing. Run: (cd auth-backend && npm install)"
[ -d frontend/node_modules ] || fail "Frontend dependencies missing. Run: (cd frontend && npm install)"
case "$EMOTION_MODEL_PATH" in /*) model_dir="$EMOTION_MODEL_PATH" ;; *) model_dir="$ROOT/$EMOTION_MODEL_PATH" ;; esac
[ -f "$model_dir/config.json" ] && [ -f "$model_dir/threshold.json" ] || fail "Emotion model not found in $model_dir (see README: model folder)."
[ -n "$JWT_SECRET_VALUE" ] || fail "JWT_SECRET is not set. Copy auth-backend/.env.example to auth-backend/.env and fill it in."
ok "venv, node_modules, emotion model and JWT_SECRET found"

for p in "$FLASK_PORT:Flask" "$API_PORT:Express" "$FRONTEND_PORT:frontend"; do
  port="${p%%:*}"; name="${p#*:}"
  if local_port_open "$port"; then
    fail "Port $port ($name) is already in use$(command -v lsof >/dev/null && printf ' by: %s' "$(lsof -nP -iTCP:"$port" -sTCP:LISTEN | awk 'NR==2{print $1" (pid "$2")"}')"). Stop it or change the port."
  fi
done
ok "ports free: Flask $FLASK_PORT, Express $API_PORT, frontend $FRONTEND_PORT"

# MongoDB: check host:port of a plain mongodb:// URI (other forms are left to Express to report).
mongo_hostport="$(printf '%s' "$MONGO_URI" | sed -n 's#^mongodb://\([^@/]*@\)\{0,1\}\([^/,?]*\).*#\2#p')"
if [ -n "$mongo_hostport" ]; then
  mongo_host="${mongo_hostport%%:*}"; mongo_port="${mongo_hostport##*:}"
  [ "$mongo_port" = "$mongo_hostport" ] && mongo_port=27017
  port_open "$mongo_host" "$mongo_port" || fail "MongoDB is not running on $mongo_host:$mongo_port. Start it, e.g.: brew services start mongodb-community@7.0"
  ok "MongoDB is running on $mongo_host:$mongo_port"
else
  echo "  (MongoDB URI is not a plain mongodb://host:port URI; Express will report connection problems.)"
fi

tags="$(curl -s -m 5 "$OLLAMA_URL/api/tags")" || fail "Ollama is not running at $OLLAMA_URL. Start it: ollama serve"
printf '%s' "$tags" | venv/bin/python -c '
import json, sys
want = sys.argv[1]
names = [m.get("name", "") for m in json.load(sys.stdin).get("models", [])]
ok = any(n == want or (":" not in want and n == want + ":latest") for n in names)
sys.exit(0 if ok else 1)' "$LLM_MODEL" || fail "Ollama model \"$LLM_MODEL\" is not pulled. Run: ollama pull $LLM_MODEL"
ok "Ollama is running at $OLLAMA_URL with model $LLM_MODEL"

mkdir -p "$LOG_DIR"
PIDS=""
TAIL_PID=""
stopping=0

stop_all() {
  [ "$stopping" = 1 ] && return
  stopping=1
  echo
  echo "Stopping..."
  [ -n "$TAIL_PID" ] && kill "$TAIL_PID" 2>/dev/null
  for pid in $PIDS; do kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null; done
  # Give them a few seconds, then force anything left.
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    alive=0
    for pid in $PIDS; do kill -0 "$pid" 2>/dev/null && alive=1; done
    [ "$alive" = 0 ] && break
    sleep 0.5
  done
  for pid in $PIDS; do kill -KILL -- "-$pid" 2>/dev/null; done
  green "Stopped Flask, Express and the frontend."
}
# Each service runs in its own process group (job control), so Ctrl+C stops its children too.
set -m
start_service() { # $1=name $2=log file, rest=command
  local name="$1" log="$2"; shift 2
  "$@" > "$log" 2>&1 &
  PIDS="$PIDS $!"
  echo "  started $name (pid $!), log: ${log#$ROOT/}"
}

# From here on, Ctrl+C (or any exit) stops whatever has been started.
trap 'stop_all; exit 0' INT TERM
trap 'stop_all' EXIT

echo "Starting services..."
start_service "Flask AI service" "$LOG_DIR/flask.log" \
  env HF_HUB_OFFLINE=1 FLASK_PORT="$FLASK_PORT" venv/bin/python backend/app.py
start_service "Express API" "$LOG_DIR/express.log" \
  env PORT="$API_PORT" AI_SERVICE_URL="$AI_SERVICE_URL" npm --prefix auth-backend start
start_service "React frontend" "$LOG_DIR/frontend.log" \
  env VITE_API_URL="$VITE_API_URL" npm --prefix frontend run dev -- --port "$FRONTEND_PORT" --strictPort
set +m

wait_for() { # $1=name $2=port $3=timeout seconds $4=log
  local i=0
  while [ "$i" -lt "$(( $3 * 2 ))" ]; do
    local_port_open "$2" && { ok "$1 is up on port $2"; return 0; }
    for pid in $PIDS; do
      if ! kill -0 "$pid" 2>/dev/null; then
        red "✗ A service exited during startup. Last lines of its log:"
        for f in "$LOG_DIR"/*.log; do echo "--- ${f#$ROOT/}"; tail -n 15 "$f"; done
        exit 1
      fi
    done
    sleep 0.5; i=$(( i + 1 ))
  done
  red "✗ $1 did not open port $2 within $3 s. See ${4#$ROOT/}"; exit 1
}
wait_for "Express API" "$API_PORT" 30 "$LOG_DIR/express.log"
wait_for "React frontend" "$FRONTEND_PORT" 30 "$LOG_DIR/frontend.log"
wait_for "Flask AI service (loading the emotion model)" "$FLASK_PORT" 180 "$LOG_DIR/flask.log"

echo
green "SereneMind is running. Open:  http://localhost:$FRONTEND_PORT"
echo "Logs follow below (also in logs/). Press Ctrl+C to stop all three services."
echo
tail -n 0 -F "$LOG_DIR/flask.log" "$LOG_DIR/express.log" "$LOG_DIR/frontend.log" &
TAIL_PID=$!

# Stay in the foreground until Ctrl+C, or until one of the services exits.
while true; do
  for pid in $PIDS; do
    if ! kill -0 "$pid" 2>/dev/null; then
      red "A service stopped unexpectedly (pid $pid); stopping the others. See logs/."
      exit 1
    fi
  done
  sleep 1
done
