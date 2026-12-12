# CarbonBOQ — one command to verify everything: `make check`
SHELL := /bin/bash
export NEXT_TELEMETRY_DISABLED := 1
.ONESHELL:
.SHELLFLAGS := -eu -o pipefail -c

PY ?= $(CURDIR)/backend/.venv/bin/python
BACKEND := $(CURDIR)/backend
FRONTEND := $(CURDIR)/frontend

.PHONY: setup setup-backend setup-frontend lint typecheck test test-backend test-frontend \
        build start-check e2e check dev-backend dev-frontend db-upgrade seed data-todo

setup: setup-backend setup-frontend

setup-backend:
	test -x $(PY) || python3 -m venv $(BACKEND)/.venv
	$(PY) -m pip install -q -r $(BACKEND)/requirements-dev.txt

setup-frontend:
	cd $(FRONTEND) && npm ci

lint:
	cd $(BACKEND) && $(PY) -m ruff check . && $(PY) -m ruff format --check .
	cd $(FRONTEND) && npm run --silent lint

typecheck:
	cd $(BACKEND) && $(PY) -m mypy app
	cd $(FRONTEND) && npm run --silent typecheck

test-backend:
	cd $(BACKEND) && $(PY) -m pytest

test-frontend:
	cd $(FRONTEND) && npm run --silent test

test: test-backend test-frontend

build:
	cd $(FRONTEND) && npm run --silent build

start-check:
	PY=$(PY) ./scripts/start_check.sh

e2e:
	PY=$(PY) ./scripts/e2e.sh

check: lint typecheck test build start-check e2e
	@echo "make check: all green"

db-upgrade:
	cd $(BACKEND) && $(PY) -m alembic upgrade head

dev-backend:
	cd $(BACKEND) && $(PY) -m uvicorn app.main:app --reload --port 8000

dev-frontend:
	cd $(FRONTEND) && npm run dev

seed:
	cd $(BACKEND) && $(PY) -m app.seed

data-todo:
	cd $(BACKEND) && $(PY) -m app.data_todo
