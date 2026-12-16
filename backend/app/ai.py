"""Gemini over REST, behind a small protocol so tests can use a fake.

The key stays on the server (GEMINI_API_KEY). Without it, get_client() returns None and the
assist endpoints answer 503; nothing is ever made up in its place.
"""

from __future__ import annotations

import json
import logging
import re
import time
from collections.abc import Callable
from typing import Any, Protocol

import httpx

from app.config import get_settings

API = "https://generativelanguage.googleapis.com/v1beta"


class AIError(Exception):
    """Gemini could not give a usable answer (HTTP error, timeout, bad JSON, failed check)."""


class GeminiClient(Protocol):
    @property
    def model(self) -> str: ...

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any: ...


# Answers that mean "try this model again later": busy, slow, or not offered to this key.
RETRY_ELSEWHERE = {404, 429, 500, 502, 503, 504}
DEFAULT_MODEL = "gemini-2.5-flash"
BUDGET = 140.0  # seconds for all Gemini calls of one API request
MAIN_TIMEOUT = 90.0
MIN_ATTEMPT = 5.0
log = logging.getLogger("carbonboq.ai")

# Model names this key can call, cached per process for an hour: (fetched at, names).
_MODELS: dict[str, tuple[float, list[str]]] = {}


def _newest(names: list[str], suffix: str) -> str | None:
    """Newest stable model named like gemini-3-flash (suffix "flash") or ...-flash-lite."""
    pattern = re.compile(rf"gemini-(\d+(?:\.\d+)?)-{suffix}")
    found = [(float(m.group(1)), n) for n in names if (m := pattern.fullmatch(n))]
    return max(found)[1] if found else None


class HttpGemini:
    """generateContent with a JSON schema. Thinking is off: these are short, structured tasks.

    The model is the one configured (GEMINI_MODEL) if this key offers it, otherwise the
    newest stable flash model the key offers. A busy, slow or missing model gets one more
    try on the newest flash-lite model.

    One client serves one API request, and all its calls share a time budget (BUDGET s)
    that ends before the frontend proxy's 150 s deadline for AI routes: the main model
    may take up to MAIN_TIMEOUT s, the fallback and any rewrite get what is left.
    """

    def __init__(
        self,
        api_key: str,
        model: str = "",
        transport: httpx.BaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._key = api_key
        self._wanted = model
        self._chosen: tuple[str, str | None] | None = None
        self._quota_spent = False
        self._clock = clock
        self._deadline = clock() + BUDGET
        self._http = httpx.Client(
            timeout=10.0, transport=transport, headers={"x-goog-api-key": api_key}
        )

    def _names(self) -> list[str]:
        cached = _MODELS.get("names")
        if cached and time.monotonic() - cached[0] < 3600:
            return cached[1]
        try:
            r = self._http.get(f"{API}/models", params={"pageSize": 1000})
        except httpx.HTTPError as exc:
            log.warning("Gemini model list failed: %s", type(exc).__name__)
            return []
        if r.status_code != 200:
            log.warning("Gemini model list answered HTTP %s", r.status_code)
            return []
        names = [m["name"].removeprefix("models/") for m in r.json().get("models", [])
                 if "generateContent" in m.get("supportedGenerationMethods", [])]  # fmt: skip
        _MODELS["names"] = (time.monotonic(), names)
        return names

    def _models(self) -> tuple[str, str | None]:
        if self._chosen is None:
            names = self._names()
            if self._wanted and (not names or self._wanted in names):
                primary = self._wanted
            else:
                primary = _newest(names, "flash") or self._wanted or DEFAULT_MODEL
            lite = _newest(names, "flash-lite")
            self._chosen = (primary, lite if lite != primary else None)
        return self._chosen

    @property
    def model(self) -> str:
        return self._models()[0]

    @staticmethod
    def _thinking(model: str) -> list[dict[str, Any] | None]:
        """Thinking settings to try in turn, least thinking first: these are short,
        structured tasks. A model that rejects one (HTTP 400) gets the next."""
        m = re.match(r"gemini-(\d+)", model)
        if m and int(m.group(1)) >= 3:
            levels = ["minimal", "low"] if "flash" in model else ["low"]
            return [{"thinkingLevel": level} for level in levels] + [None]
        if "flash" in model:
            return [{"thinkingBudget": 0}, None]
        return [None]  # 2.x pro models cannot switch thinking off

    def _post(
        self, model: str, body: dict[str, Any], thinking: dict[str, Any] | None, timeout: float
    ) -> httpx.Response:
        config = dict(body["generationConfig"])
        if thinking:
            config["thinkingConfig"] = thinking
        payload = {**body, "generationConfig": config}
        return self._http.post(
            f"{API}/models/{model}:generateContent", json=payload, timeout=timeout
        )

    def _attempt(self, model: str, body: dict[str, Any], cap: float) -> httpx.Response | None:
        """The response, or None when this model is busy, too slow or not offered."""
        settings = self._thinking(model)
        try:
            for i, thinking in enumerate(settings):
                timeout = min(cap, self._deadline - self._clock())
                if timeout < MIN_ATTEMPT:
                    log.warning("Gemini %s not tried: the request's time budget is spent", model)
                    return None
                started = self._clock()
                r = self._post(model, body, thinking, timeout)
                if r.status_code == 400 and i < len(settings) - 1:
                    self._log(model, r)
                    continue
                break
        except httpx.TimeoutException:
            log.warning("Gemini %s timed out", model)
            return None
        except httpx.HTTPError as exc:
            raise AIError(f"Gemini did not answer ({type(exc).__name__}).") from exc
        if r.status_code != 200:
            self._log(model, r)
            if r.status_code == 429 and "quota" in r.text.lower():
                self._quota_spent = True
        else:
            log.warning("Gemini %s answered in %.0f s", model, self._clock() - started)
        return None if r.status_code in RETRY_ELSEWHERE else r

    @staticmethod
    def _log(model: str, r: httpx.Response) -> None:
        log.warning("Gemini %s answered HTTP %s: %s", model, r.status_code,
                    " ".join(r.text.split())[:400])  # fmt: skip

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any:
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json",
                                 "responseSchema": schema, "temperature": 0.2},
        }  # fmt: skip
        self._quota_spent = False
        primary, lite = self._models()
        r = self._attempt(primary, body, MAIN_TIMEOUT)
        if r is None and lite:
            r = self._attempt(lite, body, BUDGET)
            if r is not None:
                self._chosen = (lite, None)
        if r is None and self._quota_spent:
            raise AIError(
                "Gemini's daily limit for this server's key is used up. "
                "Try again tomorrow, or use a key with a higher limit."
            )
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
