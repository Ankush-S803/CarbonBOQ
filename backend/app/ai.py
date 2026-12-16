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


class HttpGemini:
    def __init__(self, api_key: str, model: str, timeout: float = 25.0) -> None:
        self._key = api_key
        self.model = model
        self._timeout = timeout

    def _post(self, model: str, body: dict[str, Any]) -> httpx.Response:
        return httpx.post(f"{API}/models/{model}:generateContent", json=body,
                          headers={"x-goog-api-key": self._key}, timeout=self._timeout)  # fmt: skip

    def _fallback_model(self) -> str | None:
        """If the configured model was retired, use the newest stable "flash" model offered."""
        r = httpx.get(f"{API}/models", headers={"x-goog-api-key": self._key},
                      params={"pageSize": 200}, timeout=self._timeout)  # fmt: skip
        if r.status_code != 200:
            return None
        names = [m["name"].removeprefix("models/") for m in r.json().get("models", [])
                 if "generateContent" in m.get("supportedGenerationMethods", [])]  # fmt: skip
        stable = [n for n in names if re.fullmatch(r"gemini-\d+(\.\d+)?-flash", n)]
        key = lambda n: [float(x) for x in re.findall(r"\d+(?:\.\d+)?", n)[:1]]  # noqa: E731
        return max(stable, key=key) if stable else None

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any:
        body = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json",
                                 "responseSchema": schema, "temperature": 0.2},
        }  # fmt: skip
        try:
            r = self._post(self.model, body)
            if r.status_code == 404:
                other = self._fallback_model()
                if other:
                    self.model = other
                    r = self._post(other, body)
        except httpx.HTTPError as exc:
            raise AIError(f"Gemini did not answer ({type(exc).__name__}).") from exc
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
