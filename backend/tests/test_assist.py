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
    def __init__(self, reply: Any) -> None:
        self.reply = reply
        self.prompts: list[str] = []

    def generate_json(self, prompt: str, schema: dict[str, Any]) -> Any:
        self.prompts.append(prompt)
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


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


def test_numbers_in_reads_indian_grouping_and_ignores_stage_names() -> None:
    assert numbers_in("₹1,25,000 and 26.6% in A1-A3, A4, A5 and EN 15978") == [125000.0, 26.6]


def test_gemini_errors_pass_through() -> None:
    with pytest.raises(AIError):
        explain_results(FakeGemini(AIError("timeout")), FACTS)
