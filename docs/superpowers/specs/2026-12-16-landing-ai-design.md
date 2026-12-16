# Landing page, theme button and Gemini assist: design

## Why
The site goes in front of hackathon judges. The landing page should explain the idea in
seconds with drawings and something to touch, not a block of demo figures, and the product
should show a distinctive use of AI without weakening the data-honesty rule.

## Goals
- Theme: one sun/moon button, light and dark only. First visit follows the device; the
  choice is stored after that.
- Landing: hero headline with "Upload a BOQ" and "Try the 3-storey sample"; an interactive
  drawn cross-section of a G+2 RCC building (parts highlight on hover/tap/focus and explain
  where their carbon comes from and which swap helps; two switches, OPC to GGBS and clay
  brick to AAC, restyle the drawing); clickable stage cards with drawings (factory A1–A3,
  truck A4, crane A5); four drawn "how it works" steps; an "AI assist" section.
- Gemini feature 1, "Check my matches" (review step): for lines that need a check, Gemini
  picks a material code from the existing catalogue (or none) with a one-line reason. Shown
  as suggestions; the user accepts each one. Codes are validated server-side.
- Gemini feature 2, "Explain my results" (results step): a short plain-English summary
  built from the calculated numbers. Every number in the text must match a number in the
  facts sent; otherwise the summary is rejected and not shown. Labelled as written by
  Gemini, to be checked.

## Non-goals / anti-goals
- No carbon figures on the landing page; no stock photos.
- AI never creates emission factors or carbon values, and never changes a line on its own.
- No fake AI output: without GEMINI_API_KEY the features say "AI assist is off on this
  server" and do nothing.
- Engine, conversion, units, swap engine and data CSVs stay untouched; demo figures
  (471.3 / 346.1 tCO2e) unchanged.

## Constraints
- Key lives only in the backend environment (GEMINI_API_KEY on Render carbonboq-api);
  model name in GEMINI_MODEL with a sensible default. Calls go to
  generativelanguage.googleapis.com via httpx with JSON-schema output.
- Accessibility gate as before: keyboard reachable drawing, visible focus, AA contrast,
  reduced motion with the same end state. Tests never call the real API (mocked).

## Approaches
1. Gemini over REST from the backend, gated by an env key (chosen: the user has a key and
   named Gemini; keeps the key off the browser; easy to mock in tests).
2. Call Gemini from the browser (rejected: exposes the key).
3. A provider-agnostic layer for several LLMs (rejected for now: more surface than the
   hackathon needs; the client is one small module that can be swapped later).

## Left to the builder
Illustration details, copy wording, prompt text, timeouts and error messages.
