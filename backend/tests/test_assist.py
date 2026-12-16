"""Gemini assist: suggestions stay inside the catalogue, summaries only use real numbers.

No test calls the real API: a fake client stands in for Gemini.
"""

from typing import Any

import pytest

from app.ai import AIError
from app.assist import (
    MatchLine,
    SummaryFacts,
    explain_results,
    numbers_in,
    suggest_matches,
)
from app.materials import Material


class FakeGemini:
    model = "fake"

    def __init__(self, reply: Any) -> None:
        self.reply = reply
        self.prompts: list[str] = []

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any:
        self.prompts.append(prompt)
        reply = self.reply.pop(0) if isinstance(self.reply, list) else self.reply
        if isinstance(reply, Exception):
            raise reply
        return reply


def _mat(code: str, name: str) -> Material:
    return Material(code=code, material=name, category="concrete", declared_unit="m3",
                    kgco2e_per_unit=1.0)  # fmt: skip


MATERIALS = {
    "CONC_M25": _mat("CONC_M25", "Ready-mix concrete M25, OPC"),
    "CONC_M30": _mat("CONC_M30", "Ready-mix concrete M30, OPC"),
}


def _line(item_id: int, confidence: float = 0.4, user_edited: bool = False) -> MatchLine:
    return MatchLine(id=item_id, row_ref=f"1.{item_id}", description="RCC in lintels",
                     unit="m3", material_code="CONC_M25", confidence=confidence,
                     user_edited=user_edited)  # fmt: skip


def test_suggestions_keep_only_catalogue_codes_and_lines_that_need_a_check() -> None:
    fake = FakeGemini({"suggestions": [
        {"id": 1, "material_code": "CONC_M30", "reason": "Lintels are often M30."},
        {"id": 2, "material_code": "MADE_UP", "reason": "Invented."},
        {"id": 3, "material_code": None, "reason": "Labour only."},
        {"id": 99, "material_code": "CONC_M25", "reason": "Not asked about."},
    ]})  # fmt: skip
    lines = [_line(1), _line(2), _line(3), _line(4, user_edited=True), _line(5, confidence=0.9)]
    out = suggest_matches(fake, lines, MATERIALS)
    assert [(s.item_id, s.material_code) for s in out] == [(1, "CONC_M30"), (3, None)]
    assert out[0].material == "Ready-mix concrete M30, OPC"
    assert "MADE_UP" not in {s.material_code for s in out}
    # Lines the user set, or confident ones, are not sent at all.
    assert "1.4" not in fake.prompts[0] and "1.5" not in fake.prompts[0]


def test_no_lines_to_check_means_no_call() -> None:
    fake = FakeGemini({"suggestions": []})
    assert suggest_matches(fake, [_line(5, confidence=0.95)], MATERIALS) == []
    assert fake.prompts == []


def test_malformed_reply_is_an_error() -> None:
    with pytest.raises(AIError):
        suggest_matches(FakeGemini({"nope": 1}), [_line(1)], MATERIALS)


FACTS = SummaryFacts(
    project="Three-storey building",
    total_t=471.3,
    stages_t={"A1-A3": 418.1, "A4": 14.1, "A5": 39.2},
    top_elements=[("Superstructure", 210.5, 44.7)],
    top_materials=[("Ready-mix concrete M25, OPC", 145.6, 30.9)],
    unverified_share_pct=49.0,
    swaps=[("M25: OPC to 50% GGBS", 61.9, -19900.0)],
    scenario_t=346.1,
    saved_t=125.2,
    saved_pct=26.6,
    cost_delta_inr=-94960.0,
)


def test_summary_with_only_real_numbers_is_accepted() -> None:
    text = ("Three-storey building comes to 471.3 tCO2e across A1-A3, A4 and A5. "
            "With the swaps it falls to 346.1 t, a saving of 125.2 t (26.6%), and supply "
            "cost changes by ₹-94,960. About 49% rests on factors still to verify.")  # fmt: skip
    assert explain_results(FakeGemini({"summary": text}), FACTS) == text


def test_summary_with_an_invented_number_is_rejected() -> None:
    text = "The building emits 500 t of carbon, 471.3 t in total."
    with pytest.raises(AIError, match="not in the results"):
        explain_results(FakeGemini({"summary": text}), FACTS)


def test_rupees_are_given_with_indian_grouping() -> None:
    from app.assist import rupees

    assert rupees(-94960.0) == "₹-94,960"
    assert rupees(125000) == "₹1,25,000"
    assert rupees(-12345678.4) == "₹-1,23,45,678"
    assert "₹-94,960" in FACTS.as_text() and "94960.0" not in FACTS.as_text()


def test_numbers_inside_the_given_names_are_allowed() -> None:
    text = "Switching M25 to 50% GGBS takes the total from 471.3 t to 346.1 t."
    assert explain_results(FakeGemini({"summary": text}), FACTS) == text


def test_summary_with_a_stray_number_is_rewritten_once() -> None:
    good = "The estimate comes to 471.3 tCO2e, with 49% resting on factors to verify."
    fake = FakeGemini([{"summary": "About 43% of it is concrete, 471.3 t in all."},
                       {"summary": good}])  # fmt: skip
    assert explain_results(fake, FACTS) == good
    assert len(fake.prompts) == 2
    assert "43" in fake.prompts[1] and "not in the facts" in fake.prompts[1]


def test_numbers_in_reads_indian_grouping_and_ignores_stage_names() -> None:
    assert numbers_in("₹1,25,000 and 26.6% in A1-A3, A4, A5 and EN 15978") == [125000.0, 26.6]


def test_gemini_errors_pass_through() -> None:
    with pytest.raises(AIError):
        explain_results(FakeGemini(AIError("timeout")), FACTS)


# ------------------------------------------------------------------ endpoints

from collections.abc import Iterator  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import Engine  # noqa: E402

from app.ai import get_client  # noqa: E402
from app.main import app  # noqa: E402
from tests.samples import sample_bytes  # noqa: E402

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture
def api(engine: Engine) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.pop(get_client, None)


def _messy(c: TestClient) -> str:
    upload = ("messy_boq.xlsx", sample_bytes("messy_boq.xlsx"), XLSX)
    r = c.post("/api/projects", files={"file": upload})
    assert r.status_code == 201
    return f"/api/projects/{r.json()['id']}"


def test_ai_is_off_without_a_key(api: TestClient) -> None:
    app.dependency_overrides[get_client] = lambda: None
    url = _messy(api)
    status = api.get("/api/ai/status").json()
    assert status["enabled"] is False
    r = api.post(f"{url}/ai/suggest")
    assert r.status_code == 503 and r.json()["detail"] == "AI assist is off on this server."
    assert api.post(f"{url}/ai/summary").status_code == 503


def test_suggest_endpoint_returns_checked_suggestions(api: TestClient) -> None:
    url = _messy(api)
    items = api.get(url).json()["items"]
    flagged = [i for i in items if i["low_confidence"]]
    assert flagged
    first = flagged[0]["id"]
    reply = {
        "suggestions": [
            {"id": first, "material_code": "CONC_M25", "reason": "Grade stated as M25."},
            {"id": first + 999, "material_code": "CONC_M25", "reason": "x"},
        ]
    }
    app.dependency_overrides[get_client] = lambda: FakeGemini(reply)
    out = api.post(f"{url}/ai/suggest").json()
    assert out == [{"item_id": flagged[0]["id"], "row_ref": flagged[0]["row_ref"],
                    "material_code": "CONC_M25", "material": "Ready-mix concrete M25, OPC",
                    "reason": "Grade stated as M25."}]  # fmt: skip
    # Nothing was changed on the project.
    assert api.get(url).json()["items"] == items


def test_summary_endpoint_checks_numbers_and_reports_failures(api: TestClient) -> None:
    url = _messy(api)
    total_t = round(api.get(f"{url}/results").json()["total_kgco2e"] / 1000, 1)
    good = {"summary": f"The estimate comes to {total_t} tCO2e across A1-A5."}
    app.dependency_overrides[get_client] = lambda: FakeGemini(good)
    r = api.post(f"{url}/ai/summary")
    assert r.status_code == 200
    assert r.json()["text"] == good["summary"] and r.json()["model"] == "fake"
    app.dependency_overrides[get_client] = lambda: FakeGemini({"summary": "It is 99999.9 t."})
    bad = api.post(f"{url}/ai/summary")
    assert bad.status_code == 502 and "not in the results" in bad.json()["detail"]
    assert api.post("/api/projects/nope/ai/summary").status_code == 404
