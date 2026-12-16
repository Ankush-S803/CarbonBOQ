# Landing page, theme button and Gemini assist: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sun/moon theme button, an illustrated interactive landing page with no carbon figures, and two Gemini features (match suggestions, results summary) that never invent data.

**Architecture:** Backend module `app/ai.py` wraps Gemini REST (httpx, JSON-schema output) behind a `GeminiClient` protocol so tests inject a fake; `app/assist.py` builds prompts, validates output (catalogue codes, numeric guard) and is exposed through three endpoints. Frontend adds `components/ai/*` panels and replaces the landing components with SVG illustrations in `components/landing/*`.

**Tech Stack:** FastAPI, pydantic-settings, httpx; Next.js 16, React 19, Tailwind v4, motion; pytest, vitest, Playwright.

**Spec:** docs/superpowers/specs/2026-12-16-landing-ai-design.md

## Global Constraints
- Do not change backend/app/engine.py, conversion.py, units.py, swap_engine.py, backend/app/data/*.csv. Demo: 471.3 → 346.1 tCO2e.
- No carbon figures on the landing page; no stock photos; no emoji; sentence case.
- AI never writes a factor or a carbon value and never changes a line by itself.
- Settings: `CARBONBOQ_GEMINI_API_KEY` also accepted as plain `GEMINI_API_KEY`; `GEMINI_MODEL` default `gemini-2.5-flash`; timeout 25 s.
- Without a key: `GET /api/ai/status` → `{"enabled": false, ...}`; AI endpoints → 503 "AI assist is off on this server".
- Keyboard reachable, visible focus, AA contrast, reduced motion with identical end state.

## Review Focus
- Gemini returns a code not in the catalogue → suggestion dropped, never shown (test in Task 2).
- Gemini returns malformed JSON or times out → 502 with a plain message; UI shows it, no crash (Task 2, Task 4).
- Summary mentions a number not in the facts (e.g. "500 t") → rejected, 502 (Task 2).
- Project with no lines needing a check → empty list, UI says "Nothing needs a check" (Task 4).
- Keyboard user on the building drawing → every part focusable, explanation shown on focus (Task 6).

---

### Task 1: Theme button (light/dark, sun/moon)
**Files:** Modify `frontend/src/components/site/ThemeToggle.tsx`, `frontend/e2e/demo.spec.ts`; Test `frontend/tests/unit/theme.test.tsx`
**Interfaces:** Produces `<ThemeToggle/>`: one `<button>` with `aria-label` "Switch to dark theme" / "Switch to light theme"; `type Theme = "light" | "dark"`; first visit resolves from `prefers-color-scheme`.
- [ ] Test: clicking flips `data-theme` on `<html>` and the label; stored in `carbonboq-theme`.
- [ ] Implement; sun icon shown in dark, moon in light (inline SVG, `aria-hidden`).
- [ ] e2e: replace radio clicks with the button by label.
- [ ] Run `npx vitest run`, `npx playwright test e2e/demo.spec.ts`; commit.

### Task 2: Gemini client and assist logic (backend)
**Files:** Create `backend/app/ai.py`, `backend/app/assist.py`, `backend/tests/test_assist.py`; Modify `backend/app/config.py`, `backend/requirements.txt` (add `httpx==0.29.0`)
**Interfaces:**
- `class GeminiClient(Protocol): def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any`
- `class HttpGemini` (REST `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`, `generationConfig.responseMimeType="application/json"`, `responseSchema`); raises `AIError(str)` on HTTP error, timeout or bad JSON.
- `def get_client() -> GeminiClient | None` (None without key; tests override via FastAPI dependency).
- `def suggest_matches(client, items: list[LineItem], materials: list[Material]) -> list[MatchSuggestion]` — only items that are unmatched or low-confidence and not user-edited; at most 15 per call; drops codes not in the catalogue; `MatchSuggestion(item_id:int, row_ref:str, material_code:str|None, material:str|None, reason:str)`.
- `def explain_results(client, facts: SummaryFacts) -> str` — `SummaryFacts` holds the numbers already computed (total, stages, top elements, top materials, unverified share, applied swaps with saving and cost). Numeric guard: every number in the text (after removing thousands separators, `%`, `₹`) must equal, to the shown precision, a number in the facts (also accepting the kg↔t conversion of a fact); else `AIError("summary used a number that is not in the results")`.
- [ ] Tests with a fake client: unknown code dropped; user-edited line skipped; bad JSON → AIError; summary with "500 t" rejected; summary with "471.3 t" and "26.6%" accepted.
- [ ] Implement; `ruff`, `mypy`, `pytest tests/test_assist.py`; commit.

### Task 3: AI endpoints
**Files:** Modify `backend/app/api.py`, `backend/app/schemas.py`; Test `backend/tests/test_assist.py`
**Interfaces:** `GET /api/ai/status` → `AIStatus(enabled: bool, provider: "gemini", model: str)`; `POST /api/projects/{id}/ai/suggest` → `list[MatchSuggestionOut]`; `POST /api/projects/{id}/ai/summary` → `AISummary(text: str, model: str, facts_checked: int)`. 503 without client, 502 on AIError, 404 unknown project.
- [ ] Tests through TestClient with the dependency overridden; 503 when off.
- [ ] Implement; run backend checks; commit.

### Task 4: AI panels (frontend)
**Files:** Create `frontend/src/components/ai/MatchAssist.tsx`, `frontend/src/components/ai/ResultsSummary.tsx`; Modify `frontend/src/lib/api.ts`, `frontend/src/lib/types.ts`, `frontend/src/app/app/Workbench.tsx`; Test `frontend/tests/unit/ai.test.tsx`
**Interfaces:** `api.aiStatus()`, `api.aiSuggest(projectId)`, `api.aiSummary(projectId)`; `<MatchAssist projectId onAccept={(itemId, code) => Promise<void>} />` above the review table; `<ResultsSummary projectId version />` in results.
- [ ] Tests: off state text "AI assist is off on this server"; suggestions list with Accept per line calling onAccept; empty → "Nothing needs a check"; error message shown; summary labelled "Written by Gemini from these results. Check before use."
- [ ] Implement; vitest; commit.

### Task 5: Landing illustrations and interaction
**Files:** Create `frontend/src/components/landing/BuildingSection.tsx` (interactive SVG), `StageCards.tsx`, `HowItWorks.tsx`, `AiSection.tsx`, `illustrations.tsx` (factory, truck, crane, sheet, match, chart, report SVGs); Modify `frontend/src/app/page.tsx`; Delete `HeroTotal.tsx`, `BeforeAfter.tsx`, `Pipeline.tsx` if unused; Test `frontend/tests/unit/landing.test.tsx`
**Interfaces:** `BuildingSection` parts: footings, columns-beams, slabs, walls, rebar, finishes; each a focusable `<g role="button" tabIndex=0 aria-pressed>` with an explanation panel (`aria-live="polite"`); two switches `role="switch"` "Use GGBS concrete", "Use AAC blocks" that change fills/hatch and the explanation.
- [ ] Tests: selecting a part shows its text; switches toggle `aria-checked` and text; page renders both CTAs and no element with a tCO₂e figure.
- [ ] Implement; e2e landing test rewritten (CTAs, part click, switch); commit.

### Task 6: Docs, checks, screenshots, deploy
**Files:** Modify `README.md` (AI section, `GEMINI_API_KEY` on Render), `render.yaml` (`GEMINI_API_KEY` with `sync: false`), `scripts/screenshots.cjs`.
- [ ] `make check` green; screenshots 1440 light/dark and 390; PR, CI, merge; verify on live (AI status, and AI calls once the key is set).
