#!/usr/bin/env bash
# Boot the API with uvicorn and confirm /api/health answers. Fails the build if it does not.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PY:-$ROOT/backend/.venv/bin/python}"
PORT="${START_CHECK_PORT:-8765}"
WORK="$(mktemp -d)"
export CARBONBOQ_DATABASE_URL="${CARBONBOQ_DATABASE_URL:-sqlite:///$WORK/start_check.db}"
cd "$ROOT/backend"
if [ -f alembic.ini ]; then "$PY" -m alembic upgrade head >/dev/null; fi
"$PY" -m uvicorn app.main:app --port "$PORT" >"$WORK/uvicorn.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true; rm -rf "$WORK"' EXIT
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "start-check: backend healthy on :$PORT"
    exit 0
  fi
  if ! kill -0 $PID 2>/dev/null; then break; fi
  sleep 0.5
done
echo "start-check: backend failed to start" >&2
cat "$WORK/uvicorn.log" >&2
exit 1
