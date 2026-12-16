"""HttpGemini against a fake HTTP transport: no request leaves the machine."""

import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest

from app import ai
from app.ai import AIError, HttpGemini

SCHEMA: dict[str, Any] = {"type": "object", "properties": {"summary": {"type": "string"}}}
MODELS = ["gemini-2.5-flash", "gemini-3-flash", "gemini-3-flash-lite", "gemini-3-pro",
          "gemini-3-flash-preview-09", "gemini-2.5-flash-lite"]  # fmt: skip


def ok(payload: dict[str, Any]) -> httpx.Response:
    text = json.dumps(payload)
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


Gen = Callable[[str, int], httpx.Response]


def client(gen: Gen, wanted: str = "", models: list[str] | None = MODELS):
    """gen(model, n) answers the n-th generateContent call; ListModels answers `models`."""
    ai._MODELS.clear()
    calls: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        if req.url.path.endswith("/models"):
            if models is None:
                return httpx.Response(403)
            return httpx.Response(200, json={"models": [
                {"name": f"models/{m}", "supportedGenerationMethods": ["generateContent"]}
                for m in models]})  # fmt: skip
        calls.append(req)
        model = req.url.path.rsplit("/", 1)[1].split(":")[0]
        return gen(model, len(calls))

    return HttpGemini("k", wanted, transport=httpx.MockTransport(handler)), calls


def test_picks_the_newest_stable_flash_with_thinking_off_and_key_in_header() -> None:
    g, calls = client(lambda m, n: ok({"summary": m}))
    assert g.model == "gemini-3-flash"
    assert g.generate_json("p", SCHEMA) == {"summary": "gemini-3-flash"}
    old, old_calls = client(lambda m, n: ok({"summary": m}), wanted="gemini-2.5-flash")
    old.generate_json("p", SCHEMA)
    body = json.loads(old_calls[0].content)
    assert body["generationConfig"]["thinkingConfig"] == {"thinkingBudget": 0}
    assert calls[0].headers["x-goog-api-key"] == "k"
    assert "k" not in str(calls[0].url.params)


def test_a_configured_model_is_used_when_the_key_offers_it() -> None:
    g, _ = client(lambda m, n: ok({"summary": m}), wanted="gemini-2.5-flash")
    assert g.generate_json("p", SCHEMA) == {"summary": "gemini-2.5-flash"}
    g, _ = client(lambda m, n: ok({"summary": m}), wanted="gemini-9-flash")
    assert g.generate_json("p", SCHEMA) == {"summary": "gemini-3-flash"}


def test_busy_slow_or_missing_model_falls_back_to_the_newest_lite_once() -> None:
    for first in (httpx.Response(503), httpx.Response(404), None):

        def gen(m: str, n: int, first: httpx.Response | None = first) -> httpx.Response:
            if n == 1:
                if first is None:
                    raise httpx.ReadTimeout("slow")
                return first
            return ok({"summary": m})

        g, calls = client(gen)
        assert g.generate_json("p", SCHEMA) == {"summary": "gemini-3-flash-lite"}
        assert len(calls) == 2


def test_both_busy_says_gemini_is_busy() -> None:
    g, calls = client(lambda m, n: httpx.Response(503))
    with pytest.raises(AIError, match="Gemini is busy right now"):
        g.generate_json("p", SCHEMA)
    assert len(calls) == 2


def test_used_up_quota_says_so_instead_of_busy() -> None:
    quota = {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED",
                       "message": "You exceeded your current quota"}}  # fmt: skip

    def gen(m: str, n: int) -> httpx.Response:
        return httpx.Response(429, json=quota) if n == 1 else httpx.Response(503)

    g, calls = client(gen)
    with pytest.raises(AIError, match="daily limit"):
        g.generate_json("p", SCHEMA)
    assert len(calls) == 2


def test_bad_request_steps_down_the_thinking_levels_then_is_reported() -> None:
    g, calls = client(lambda m, n: httpx.Response(400, json={"error": {"message": "bad"}}))
    with pytest.raises(AIError, match="HTTP 400"):
        g.generate_json("p", SCHEMA)
    assert len(calls) == 3  # minimal, low, then no thinking setting; then give up


def test_without_a_model_list_it_uses_the_configured_or_default_model() -> None:
    g, _ = client(lambda m, n: ok({"summary": m}), models=None)
    assert g.generate_json("p", SCHEMA) == {"summary": ai.DEFAULT_MODEL}


def test_gemini_3_flash_thinks_minimally_and_pro_thinks_low() -> None:
    g, calls = client(lambda m, n: ok({"summary": m}))
    g.generate_json("p", SCHEMA)
    assert json.loads(calls[0].content)["generationConfig"]["thinkingConfig"] == {
        "thinkingLevel": "minimal"
    }
    g, calls = client(lambda m, n: ok({"summary": m}), wanted="gemini-3-pro")
    g.generate_json("p", SCHEMA)
    assert json.loads(calls[0].content)["generationConfig"]["thinkingConfig"] == {
        "thinkingLevel": "low"
    }


def test_rejected_thinking_levels_step_down_on_the_same_model() -> None:
    def gen(m: str, n: int) -> httpx.Response:
        if n == 1:
            return httpx.Response(400, json={"error": {"message": "MINIMAL not supported"}})
        return ok({"summary": m})

    g, calls = client(gen)
    assert g.generate_json("p", SCHEMA) == {"summary": "gemini-3-flash"}
    levels = [json.loads(c.content)["generationConfig"].get("thinkingConfig") for c in calls]
    assert levels == [{"thinkingLevel": "minimal"}, {"thinkingLevel": "low"}]
    assert all("gemini-3-flash:" in str(c.url) for c in calls)


class Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


def budgeted(gen: Gen, clock: Clock) -> tuple[HttpGemini, list[httpx.Request]]:
    ai._MODELS.clear()
    calls: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        if req.url.path.endswith("/models"):
            return httpx.Response(200, json={"models": [
                {"name": f"models/{m}", "supportedGenerationMethods": ["generateContent"]}
                for m in MODELS]})  # fmt: skip
        calls.append(req)
        return gen(req.url.path.rsplit("/", 1)[1].split(":")[0], len(calls))

    return HttpGemini("k", transport=httpx.MockTransport(handler), clock=clock), calls


def test_the_main_model_gets_90_s_and_the_fallback_what_is_left_of_140() -> None:
    clock = Clock()

    def gen(m: str, n: int) -> httpx.Response:
        if n == 1:
            clock.now += 90
            raise httpx.ReadTimeout("slow")
        return ok({"summary": m})

    g, calls = budgeted(gen, clock)
    assert g.generate_json("p", SCHEMA) == {"summary": "gemini-3-flash-lite"}
    assert calls[0].extensions["timeout"]["read"] == 90
    assert calls[1].extensions["timeout"]["read"] == 50


def test_no_attempt_starts_without_time_left() -> None:
    clock = Clock()

    def gen(m: str, n: int) -> httpx.Response:
        clock.now += 138
        raise httpx.ReadTimeout("slow")

    g, calls = budgeted(gen, clock)
    with pytest.raises(AIError, match="busy"):
        g.generate_json("p", SCHEMA)
    assert len(calls) == 1
    with pytest.raises(AIError, match="busy"):  # a second call (a rewrite) has no time either
        g.generate_json("p", SCHEMA)
    assert len(calls) == 1
