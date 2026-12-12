# CarbonBOQ

Embodied-carbon calculator for Indian construction bills of quantities (BOQs).
Upload a BOQ (.xlsx / .csv / text PDF) and get kgCO₂e by building element and EN 15978 stage (A1–A5).

## Run locally

```bash
make setup          # backend venv + frontend npm ci
make dev-backend    # FastAPI on :8000
make dev-frontend   # Next.js on :3000
```

Or with Docker: `docker compose up --build`.

## Verify

```bash
make check          # lint + type-check + all tests + frontend build + backend start check
```
