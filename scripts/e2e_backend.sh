#!/usr/bin/env bash
# Backend for the Playwright run: fresh SQLite database (unless CARBONBOQ_DATABASE_URL is set).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PY:-$ROOT/backend/.venv/bin/python}"
WORK="$(mktemp -d)"
export CARBONBOQ_DATABASE_URL="${CARBONBOQ_E2E_DATABASE_URL:-sqlite:///$WORK/e2e.db}"
cd "$ROOT/backend"
"$PY" -m alembic upgrade head
exec "$PY" -m uvicorn app.main:app --port "${E2E_API_PORT:-8000}"
