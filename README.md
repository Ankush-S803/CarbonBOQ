# CarbonBOQ

An embodied-carbon calculator for Indian construction bills of quantities (BOQs).

Upload a BOQ as `.xlsx`, `.csv` or a text-based PDF. CarbonBOQ parses the line items,
matches each one to a material and emission factor, and reports embodied carbon by
building element and by EN 15978 life-cycle stage (A1–A3 product, A4 transport,
A5 construction). It then tests lower-carbon swaps (GGBS or fly-ash concrete, AAC or
fly-ash blocks, scrap-based EAF rebar), showing carbon saved against the change in
supply cost, and exports a PDF section for IGBC, GRIHA or LEED documentation.

Every number on screen comes from the calculation. Nothing is hard-coded. Every emission
factor and cost rate shows its source, and any value that is not confirmed against a
published document is flagged `needs_verification` in the UI, in the PDF and in
[`docs/DATA_TODO.md`](docs/DATA_TODO.md).

![Landing page with a live result for the three-storey sample](docs/screenshots/landing.png)

| Review parsed lines and fix matches | Results by element and stage |
|---|---|
| ![Review table](docs/screenshots/review.png) | ![Results dashboard](docs/screenshots/results.png) |

![Swap panel with GGBS concrete and AAC blocks applied](docs/screenshots/swaps.png)

These screenshots come from `scripts/screenshots.cjs`, run against the real app with the
`samples/three_storey_building.xlsx` BOQ.

## The demo scenario

For the three-storey sample (900 m² built-up area assumed):

| | tCO₂e |
|---|---:|
| Baseline, A1–A5 | 471.3 (A1–A3 418.1, A4 14.1, A5 39.2) |
| With M25 OPC → 50% GGBS and clay brick → AAC | 346.1 |
| Saved | 125.2 (26.6%) |
| Supply cost change | −₹94,960 (indicative rates, see below) |

These figures are what the engine computes today from the seeded data. The e2e test
applies the same two swaps through the UI and checks that the screen matches the API.
About half of the baseline rests on `needs_verification` factors, so treat these figures
as a worked example, not a benchmark.

## Run it

Requirements: Python 3.12+ (CI uses 3.13), Node 22, and optionally PostgreSQL 16.

```bash
make setup
```

```bash
make dev-backend    # FastAPI on http://127.0.0.1:8000 (SQLite at backend/carbonboq.db by default)
```

```bash
make dev-frontend   # Next.js on http://127.0.0.1:3000, proxies /api to the backend
```

To use PostgreSQL, set `CARBONBOQ_DATABASE_URL`, for example
`postgresql+psycopg://carbonboq:carbonboq@localhost:5432/carbonboq`, then run
`make db-upgrade`. Reference data (factors, costs, swaps) is seeded from
`backend/app/data/*.csv` when the backend starts.

With Docker (Postgres, backend and frontend):

```bash
docker compose up --build
```

No API key is needed. Matching uses TF-IDF and fuzzy string scoring by default. To try
sentence-transformer embeddings instead, install `backend/requirements-embeddings.txt` and
set `CARBONBOQ_MATCHER=embeddings`. If the model cannot load, matching falls back to TF-IDF.

### Checks

```bash
make check
```

This runs ruff and ESLint, mypy and `tsc`, pytest (backend), vitest (frontend), the
production Next.js build, a backend start check (migrate a fresh database, boot uvicorn,
hit `/api/health`), and the Playwright end-to-end suite. GitHub Actions
(`.github/workflows/ci.yml`) runs the same `make check` against a PostgreSQL 16 service.

Other targets: `make e2e` (Playwright only), `make data-todo` (regenerate
`docs/DATA_TODO.md`), `make seed`.

## Deploy on Render

`render.yaml` is a Render Blueprint: a PostgreSQL database (`carbonboq-db`), the FastAPI
backend (`carbonboq-api`) and the Next.js frontend (`carbonboq-web`), all on the free plan
in the Singapore region.

1. In the Render dashboard choose **New → Blueprint** and connect this GitHub repository.
2. Click **Apply**. The database is created first, then both services build from their
   Dockerfiles. The backend runs its database migrations and seeds the emission factors
   on start.
3. Check `https://carbonboq-api.onrender.com/api/health` returns `{"status":"ok"}`, then open
   the frontend's URL (`https://carbonboq-web.onrender.com`).

Notes:

- The frontend finds the backend through `CARBONBOQ_API_URL`, preset to
  `https://carbonboq-api.onrender.com`. If Render gave the backend another URL (the name was
  taken), set the real one on `carbonboq-web` under **Environment**; it is read at run time,
  so the service restart Render does on save is enough. A bare host without `https://` works.
- The backend reads the database URL Render provides; `postgres://` and `postgresql://`
  URLs are switched to the psycopg driver automatically.
- Free web services sleep after a period without traffic. The first visit after a pause
  shows "Starting the calculation server…" and the page reloads itself when the backend is
  up (usually under a minute). To avoid the wait, use a paid instance for `carbonboq-api` or
  have an uptime monitor request `/api/health` every 10 minutes.
- Render's free PostgreSQL has a time limit; check Render's current free-tier terms, and
  move to a paid database plan to keep data.
- Uploaded BOQs are stored in the database with no login. Anyone with a project's link
  can open it.

## Using it

1. **Upload** a BOQ on `/app`, or open one of the three samples in `samples/`.
2. **Review** the parsed lines. Each row shows its matched material, a confidence score
   and the reason for the match. Rows below 0.6 confidence, and rows whose unit cannot be
   converted, are highlighted. Pick a different material or set a thickness to fix them.
3. **Set assumptions**: transport distances and mode per category, wastage rates, site
   energy (a percentage, or metered kWh and diesel litres), and built-up area for the
   kgCO₂e/m² intensity.
4. **Results**: totals by stage, a stacked chart by element and stage, the top materials,
   and a line-by-line table.
5. **Swaps**: each swap is evaluated on its own against the baseline, keeping function
   constant (same volume of concrete, same wall area, same mass of steel). Apply any
   combination to see the scenario.
6. **Export**: a PDF report section for IGBC, GRIHA or LEED, with methodology,
   assumptions, sources and limitations.

`/methodology` documents every formula and lists every factor in use, with its source and
status.

## Architecture

```
frontend/  Next.js (App Router, TypeScript), Tailwind CSS, Recharts
  src/app/            /, /app (Workbench), /methodology
  src/components/     upload, review table, assumptions, results, swaps, export, charts
  e2e/                Playwright tests
backend/   FastAPI, pandas, pydantic, SQLAlchemy + Alembic, ReportLab
  app/parser.py       xlsx / csv / pdf to line items (header detection, wrapped rows, units)
  app/matcher.py      rule layer + TF-IDF/RapidFuzz ranker (optional embeddings)
  app/conversion.py   BOQ unit to declared unit (density, thickness, kg/m², kg/unit)
  app/engine.py       EN 15978 A1–A3, A4, A5
  app/swap_engine.py  swap evaluation and scenarios
  app/report.py       PDF report
  app/data/*.csv      reference data with sources (seeded into the database)
samples/   three example BOQs
docs/      DATA_TODO.md, screenshots
```

### Calculation

- **A1–A3** = quantity in declared unit × emission factor. Ready-mix concrete and mortar
  factors are derived from an assumed mix design (cement, GGBS, fly ash, aggregate in
  kg/m³) multiplied by ICE v3.0 constituent factors. For example, M25 OPC =
  350 × 0.912 + 1,900 × 0.00747 = 333.39 kgCO₂e/m³.
- **A4** = mass (t) × distance (km) × mode factor (kgCO₂e/t·km). Default road freight
  0.107 kgCO₂e/t·km; default distances per material category.
- **A5** = wastage plus site energy. Wastage uses the RICS wastage factor
  WF = WR / (1 − WR), applied to the A1–A3 and A4 of the material. Site energy is 2% of
  A1–A3 by default (a CarbonBOQ assumption), or metered kWh × the CEA grid factor plus
  diesel litres × 2.66 kgCO₂e/l.

A hand-checked example is in `backend/tests/test_engine.py`. 120 m³ of M25 concrete gives
A1–A3 40,006.8, A4 924.48, A5 wastage 2,154.28, total 43,085.56 kgCO₂e.

## Data sources

| Data | Source | Status |
|---|---|---|
| OPC cement, TMT rebar (world average), steel sections, clay brick, float glass | ICE v3.0 (Circular Ecology / University of Bath) | `cited` |
| GGBS, fly ash, aggregates, AAC, EAF rebar, tiles, paint, aluminium and others | ICE v3.0 / v2.0, values recalled | `needs_verification` |
| Concrete and mortar | Assumed mix designs × ICE constituents | `needs_verification` |
| Grid electricity | CEA CO₂ Baseline Database (India) | `needs_verification` |
| Freight, diesel | UK DESNZ GHG conversion factors | `needs_verification` |
| Wastage rates | RICS Whole Life Carbon Assessment (2017), defaults as recalled | `needs_verification` |
| Supply cost rates | Indicative estimates by the CarbonBOQ author | `needs_verification` |

The full list, with the reason each row is flagged, is in
[`docs/DATA_TODO.md`](docs/DATA_TODO.md). A test keeps that file in sync with the CSVs.

## Limitations

- **Most factors are unverified.** The app was built without access to the source
  documents, so only a few values are marked `cited`. Before using a result in a
  submission, check every `needs_verification` row against the ICE workbook, Indian EPDs
  and the current CEA database.
- **ICE values are mostly UK/global.** Indian clay bricks (coal-fired clamps and kilns) and
  primary steel (BF-BOF route) are likely to be more carbon-intensive than the factors
  used here, so the baseline is probably an underestimate.
- **Cost rates are indicative.** They are not from CPWD DSR or any published schedule.
  Replace them with DSR rates or local quotes before quoting a cost change.
- **Scope is A1–A5 for materials in the BOQ.** Use stage (B), end of life (C) and module D
  are not calculated. MEP services, labour-only items and earthwork are excluded.
  Masonry mortar is counted only where the BOQ lists it as a separate item. Biogenic
  carbon in timber is excluded.
- **Matching is lexical by default.** Unusual descriptions can be matched wrongly. Every
  match shows its confidence, and low-confidence rows are flagged for review. The
  embeddings matcher is optional and has not been tested with a real model in CI.
- **Unit conversion fails rather than guesses.** An m² item with no thickness in its
  description uses the material's default thickness (listed in DATA_TODO). Set the real
  thickness in the review step. A row whose unit cannot be converted is left out of the
  total and flagged, not estimated.
- **PDF parsing needs a text layer.** Scanned PDFs are rejected; there is no OCR.
- **The PDF report is not a compliant LCA.** It is a documentation aid for IGBC, GRIHA and
  LEED credits and still needs review by an assessor.
- `docker compose` has not been run end to end in this repository's CI; `make check` and
  CI cover the backend, frontend and e2e flow without Docker.

## Samples

See [`samples/README.md`](samples/README.md): a small residential BOQ (CSV and PDF),
a three-storey building (xlsx), and a deliberately messy BOQ (merged headers, wrapped
rows, missing units, typos) for testing the parser and the review step.
