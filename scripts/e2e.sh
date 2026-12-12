#!/usr/bin/env bash
# Run the Playwright end-to-end suite against a production build.
# Expects `npm run build` to have run (make check builds first).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/frontend"
export PY="${PY:-$ROOT/backend/.venv/bin/python}"
npx playwright test --trace off "$@"
