#!/usr/bin/env bash
# Start CarbonBOQ for the demo recording: FastAPI on :8000 and the production Next.js build on :3000.
# Uses CARBONBOQ_DATABASE_URL if set (e.g. a PostgreSQL database), otherwise a fresh SQLite file.
# Alternative: `docker compose up --build` from the repo root serves the same app on :3000.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PY:-$ROOT/backend/.venv/bin/python}"
export CARBONBOQ_DATABASE_URL="${CARBONBOQ_DATABASE_URL:-sqlite:///$(mktemp -d)/demo.db}"

(cd "$ROOT/backend" && "$PY" -m alembic upgrade head)
(cd "$ROOT/backend" && exec "$PY" -m uvicorn app.main:app --port 8000) &
BACK=$!
if [ ! -f "$ROOT/frontend/.next/BUILD_ID" ]; then (cd "$ROOT/frontend" && npm run build); fi
(cd "$ROOT/frontend" && exec npx next start -p 3000) &
FRONT=$!
trap 'kill $BACK $FRONT 2>/dev/null' EXIT INT TERM
wait
