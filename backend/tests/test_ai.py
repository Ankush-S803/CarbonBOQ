"""HttpGemini against a fake HTTP transport: no request leaves the machine."""

import json
from typing import Any

import httpx
import pytest

from app.ai import AIError, HttpGemini

SCHEMA: dict[str, Any] = {"type": "object", "properties": {"summary": {"type": "string"}}}


def ok(payload: dict[str, Any]) -> httpx.Response:
    text = json.dumps(payload)
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})


def client(handler: Any) -> tuple[HttpGemini, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def record(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return handler(req, len(seen))

    return HttpGemini("k", "gemini-2.5-flash", transport=httpx.MockTransport(record)), seen


def test_thinking_is_off_and_the_key_goes_in_a_header() -> None:
    g, seen = client(lambda req, n: ok({"summary": "x"}))
    assert g.generate_json("p", SCHEMA) == {"summary": "x"}
    body = json.loads(seen[0].content)
    assert body["generationConfig"]["thinkingConfig"] == {"thinkingBudget": 0}
    assert seen[0].headers["x-goog-api-key"] == "k"
    assert "k" not in str(seen[0].url.params)


def test_busy_model_falls_back_to_the_lite_model_once() -> None:
    g, seen = client(lambda req, n: httpx.Response(503) if n == 1 else ok({"summary": "y"}))
    assert g.generate_json("p", SCHEMA) == {"summary": "y"}
    assert "gemini-2.5-flash:generateContent" in str(seen[0].url)
    assert "gemini-2.5-flash-lite:generateContent" in str(seen[1].url)
    assert g.model == "gemini-2.5-flash-lite"


def test_timeout_then_busy_says_gemini_is_busy() -> None:
    def handler(req: httpx.Request, n: int) -> httpx.Response:
        if n == 1:
            raise httpx.ReadTimeout("slow", request=req)
        return httpx.Response(503)

    g, seen = client(handler)
    with pytest.raises(AIError, match="Gemini is busy right now"):
        g.generate_json("p", SCHEMA)
    assert len(seen) == 2


def test_bad_request_is_not_retried() -> None:
    g, seen = client(lambda req, n: httpx.Response(400))
    with pytest.raises(AIError, match="HTTP 400"):
        g.generate_json("p", SCHEMA)
    assert len(seen) == 1
