"""Gemini over REST, behind a small protocol so tests can use a fake.

The key stays on the server (GEMINI_API_KEY). Without it, get_client() returns None and the
assist endpoints answer 503; nothing is ever made up in its place.
"""

from __future__ import annotations

import json
import re
from typing import Any, Protocol

import httpx

from app.config import get_settings

API = "https://generativelanguage.googleapis.com/v1beta"


class AIError(Exception):
    """Gemini could not give a usable answer (HTTP error, timeout, bad JSON, failed check)."""


class GeminiClient(Protocol):
    model: str

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any: ...


# Answers that mean "try again shortly", not "your request is wrong".
BUSY = {429, 500, 502, 503, 504}
LITE = "gemini-2.5-flash-lite"


class HttpGemini:
    """generateContent with a JSON schema. Thinking is off: these are short, structured tasks.

    A busy model (429/5xx) or a timeout gets one more try on the lighter flash model, so a
    request takes at most two timeouts, inside the frontend proxy's deadline.
    """

    def __init__(
        self,
        api_key: str,
        model: str,
        timeout: float = 30.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._key = api_key
        self.model = model
        self._http = httpx.Client(
            timeout=timeout, transport=transport, headers={"x-goog-api-key": api_key}
        )

    def _post(self, model: str, body: dict[str, Any]) -> httpx.Response:
        return self._http.post(f"{API}/models/{model}:generateContent", json=body)

    def _fallback_model(self) -> str | None:
        """If the configured model was retired, use the newest stable "flash" model offered."""
        r = self._http.get(f"{API}/models", params={"pageSize": 200})
        if r.status_code != 200:
            return None
        names = [m["name"].removeprefix("models/") for m in r.json().get("models", [])
                 if "generateContent" in m.get("supportedGenerationMethods", [])]  # fmt: skip
        stable = [n for n in names if re.fullmatch(r"gemini-\d+(\.\d+)?-flash", n)]
        key = lambda n: [float(x) for x in re.findall(r"\d+(?:\.\d+)?", n)[:1]]  # noqa: E731
        return max(stable, key=key) if stable else None

    def _attempt(self, model: str, body: dict[str, Any]) -> httpx.Response | None:
        """The response, or None when the model is busy or too slow."""
        try:
            r = self._post(model, body)
            if r.status_code == 404 and model == self.model:
                other = self._fallback_model()
                if other:
                    self.model = model = other
                    r = self._post(other, body)
        except httpx.TimeoutException:
            return None
        except httpx.HTTPError as exc:
            raise AIError(f"Gemini did not answer ({type(exc).__name__}).") from exc
        return None if r.status_code in BUSY else r

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any:
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json",
                                 "responseSchema": schema, "temperature": 0.2},
        }  # fmt: skip
        if "flash" in self.model:  # pro models cannot switch thinking off
            body["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
        r = self._attempt(self.model, body)
        if r is None and self.model != LITE:
            r = self._attempt(LITE, body)
            if r is not None:
                self.model = LITE
        if r is None:
            raise AIError("Gemini is busy right now. Try again in a minute.")
        if r.status_code != 200:
            raise AIError(f"Gemini returned HTTP {r.status_code}.")
        try:
            text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
        except (KeyError, IndexError, ValueError, TypeError) as exc:
            raise AIError("Gemini's answer was not in the expected form.") from exc


def get_client() -> GeminiClient | None:
    s = get_settings()
    return HttpGemini(s.gemini_api_key, s.gemini_model) if s.gemini_api_key else None
