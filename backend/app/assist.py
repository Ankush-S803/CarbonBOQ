"""What CarbonBOQ asks Gemini, and the checks on what comes back.

Two rules hold whatever the model says:
- a suggested material must be a code from the catalogue (or none), and is only a suggestion;
- a summary may only use numbers the calculation produced; any other number rejects it.
Gemini never supplies an emission factor or a carbon value.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from app.ai import AIError, GeminiClient
from app.matcher import LOW_CONFIDENCE
from app.materials import Material

MAX_LINES = 15


@dataclass
class MatchLine:
    id: int
    row_ref: str
    description: str
    unit: str
    material_code: str | None
    confidence: float
    user_edited: bool


@dataclass
class MatchSuggestion:
    item_id: int
    row_ref: str
    material_code: str | None
    material: str | None
    reason: str


def needs_check(line: MatchLine) -> bool:
    return not line.user_edited and (line.material_code is None or line.confidence < LOW_CONFIDENCE)


SUGGEST_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "suggestions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "integer"},
                    "material_code": {"type": "string", "nullable": True},
                    "reason": {"type": "string"},
                },
                "required": ["id", "material_code", "reason"],
            },
        }
    },
    "required": ["suggestions"],
}


def _suggest_prompt(lines: list[MatchLine], materials: dict[str, Material]) -> str:
    catalogue = "\n".join(
        f"{m.code}: {m.material} (per {m.declared_unit}, {m.category})" for m in materials.values()
    )
    rows = "\n".join(
        f'id={li.id} | line {li.row_ref} | "{li.description}" | unit {li.unit} | '
        f"current match {li.material_code or 'none'}"
        for li in lines
    )
    return (
        "You help a quantity surveyor in India match bill-of-quantities lines to building "
        "materials for an embodied-carbon estimate (EN 15978 A1-A5).\n"
        "For each line, choose the single best material code from the catalogue below, "
        "or null when the line has no permanent material (labour, excavation, formwork, "
        "lump sums) or nothing in the catalogue fits. Never invent a code. Read Indian "
        "conventions: M25/M30 concrete grades, 1:2:4 nominal mixes, Fe500 TMT, AAC, "
        "fly ash, GGBS, cft/sft units. Give a reason of at most 20 words, naming the clue "
        "in the description. Do not mention emission factors or carbon numbers.\n\n"
        f"Catalogue:\n{catalogue}\n\nLines:\n{rows}"
    )


def suggest_matches(
    client: GeminiClient, lines: list[MatchLine], materials: dict[str, Material]
) -> list[MatchSuggestion]:
    asked = [li for li in lines if needs_check(li)][:MAX_LINES]
    if not asked:
        return []
    reply = client.generate_json(_suggest_prompt(asked, materials), SUGGEST_SCHEMA)
    try:
        raw = reply["suggestions"]
        assert isinstance(raw, list)
    except (KeyError, TypeError, AssertionError) as exc:
        raise AIError("Gemini's answer was not in the expected form.") from exc
    by_id = {li.id: li for li in asked}
    out: list[MatchSuggestion] = []
    seen: set[int] = set()
    for s in raw:
        if not isinstance(s, dict):
            continue
        item_id, code = s.get("id"), s.get("material_code") or None
        line = by_id.get(item_id) if isinstance(item_id, int) else None
        if line is None or line.id in seen or (code is not None and code not in materials):
            continue
        seen.add(line.id)
        reason = str(s.get("reason", "")).strip()[:200]
        out.append(MatchSuggestion(line.id, line.row_ref, code,
                                   materials[code].material if code else None, reason))  # fmt: skip
    return sorted(out, key=lambda s: [li.id for li in asked].index(s.item_id))


# ------------------------------------------------------------------ summary


def rupees(x: float) -> str:
    """Whole rupees with Indian grouping: ₹-94,960, ₹1,25,000."""
    n = round(abs(x))
    digits = str(n)
    head, tail = digits[:-3], digits[-3:]
    groups: list[str] = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    body = ",".join([*groups, tail]) if groups else tail
    return f"₹{'-' if x < 0 and n else ''}{body}"


@dataclass
class SummaryFacts:
    project: str
    total_t: float
    stages_t: dict[str, float]
    top_elements: list[tuple[str, float, float]]  # label, tonnes, share %
    top_materials: list[tuple[str, float, float]]
    unverified_share_pct: float
    swaps: list[tuple[str, float, float | None]] = field(default_factory=list)  # title, t, ₹
    scenario_t: float | None = None
    saved_t: float | None = None
    saved_pct: float | None = None
    cost_delta_inr: float | None = None
    intensity_kg_m2: float | None = None

    def values(self) -> list[float]:
        v: list[float] = [self.total_t, self.unverified_share_pct, *self.stages_t.values()]
        for _, t, share in self.top_elements + self.top_materials:
            v += [t, share]
        for _, t, inr in self.swaps:
            v += [t] + ([inr] if inr is not None else [])
        v += [x for x in (self.scenario_t, self.saved_t, self.saved_pct, self.cost_delta_inr,
                          self.intensity_kg_m2) if x is not None]  # fmt: skip
        # Numbers that are part of the names given ("M25: OPC to 50% GGBS").
        names = [self.project] + [n for n, _, _ in self.top_elements + self.top_materials]
        v += [x for name in names + [t for t, _, _ in self.swaps] for x in numbers_in(name)]
        # Counts the text may state ("two swaps", "top three materials").
        v += [float(len(self.swaps)), float(len(self.top_elements)), float(len(self.top_materials))]
        return v

    def as_text(self) -> str:
        lines = [f"Project: {self.project}", f"Total A1-A5: {self.total_t} tCO2e"]
        lines += [f"Stage {k}: {t} t" for k, t in self.stages_t.items()]
        if self.intensity_kg_m2 is not None:
            lines.append(f"Intensity: {self.intensity_kg_m2} kgCO2e per m2")
        lines += [f"Element {n}: {t} t ({s}% of total)" for n, t, s in self.top_elements]
        lines += [f"Material {n}: {t} t ({s}% of total)" for n, t, s in self.top_materials]
        lines.append(f"Share of total resting on factors still to verify: "
                     f"{self.unverified_share_pct}%")  # fmt: skip
        for title, t, inr in self.swaps:
            cost = f", supply cost change {rupees(inr)}" if inr is not None else ", cost not priced"
            lines.append(f"Applied swap {title}: saves {t} t{cost}")
        if self.scenario_t is not None:
            lines.append(
                f"With the applied swaps: {self.scenario_t} t, saving {self.saved_t} t "
                f"({self.saved_pct}%), supply cost change "
                + (rupees(self.cost_delta_inr) if self.cost_delta_inr is not None else "not priced")
            )
        return "\n".join(lines)


SUMMARY_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {"summary": {"type": "string"}},
    "required": ["summary"],
}

# Names that contain digits but are not quantities.
_NOT_QUANTITIES = re.compile(
    r"\bA\d(?:\s*[-–]\s*A?\d)?\b|\b[BCD]\d(?:\s*[-–]\s*[BCD]?\d)?\b|\bEN\s*\d+\b|\bIS\s*\d+\b"
    r"|\bM\s?\d{1,2}(?:\.\d)?\b|\bFe\s?\d{3}D?\b|CO2|CO₂|\bm[23²³]\b|\bG\+\d\b|\b\d:\d(?::\d)?\b"
    r"|\bv\d+(?:\.\d+)?\b"
)
_NUMBER = re.compile(r"[-−]?\d[\d,]*(?:\.\d+)?")


def numbers_in(text: str) -> list[float]:
    cleaned = _NOT_QUANTITIES.sub(" ", text)
    out = []
    for tok in _NUMBER.findall(cleaned):
        tok = tok.replace(",", "").replace("−", "-")
        if tok.strip("-"):
            out.append(float(tok))
    return out


def _decimals(n: float) -> int:
    s = repr(abs(n))
    return len(s.split(".")[1].rstrip("0")) if "." in s else 0


def _matches(n: float, facts: list[float]) -> bool:
    n = abs(n)
    d = _decimals(n)
    for f in facts:
        for v in (abs(f), abs(f) * 1000, abs(f) / 1000):  # t ↔ kg
            if round(v, d) == round(n, d):
                return True
    return False


def _summary_text(reply: Any) -> str:
    try:
        text = str(reply["summary"]).strip()
    except (KeyError, TypeError) as exc:
        raise AIError("Gemini's answer was not in the expected form.") from exc
    if not text:
        raise AIError("Gemini returned an empty summary.")
    return text


def explain_results(client: GeminiClient, facts: SummaryFacts) -> str:
    """A checked summary. A draft with a number not in the facts is sent back once to be
    rewritten; if the rewrite still has one, nothing is shown."""
    prompt = (
        "Write a plain-English summary (90 to 140 words, two short paragraphs, no headings, "
        "no bullet points) of this embodied-carbon estimate for an Indian building, for a "
        "client or an IGBC/GRIHA submission note. Say where most carbon sits, what the "
        "applied swaps change (if any) and that the share resting on unverified factors "
        "should be checked. Use ONLY the numbers below, copied exactly as written with "
        "their decimals: do not round them, compute new numbers, ranges or percentages, "
        "or claim certification credits. If a number is not listed, describe it in words "
        "instead.\n\n" + facts.as_text()
    )
    allowed = facts.values()
    text = _summary_text(client.generate_json(prompt, SUMMARY_SCHEMA))
    stray = [n for n in numbers_in(text) if not _matches(n, allowed)]
    if stray:
        retry = (
            prompt
            + "\n\nYour previous draft was:\n"
            + text
            + f"\n\nIt used {', '.join(f'{n:g}' for n in stray)}, which is not in the facts. "
            "Rewrite it using only the numbers listed above, exactly as written."
        )
        text = _summary_text(client.generate_json(retry, SUMMARY_SCHEMA))
        stray = [n for n in numbers_in(text) if not _matches(n, allowed)]
    if stray:
        raise AIError("Gemini's summary used a number that is not in the results "
                      f"({stray[0]:g}), so it was not shown.")  # fmt: skip
    return text


def summary_facts(name: str, result: Any, breakdown: Any, top: int = 3) -> SummaryFacts:
    """Facts for the summary from a ProjectResult and a ScenarioBreakdown, rounded as shown."""

    def t(kg: float) -> float:
        return round(kg / 1000, 1)

    def pct(frac: float) -> float:
        return round(frac * 100, 1)

    total = result.total_kgco2e
    facts = SummaryFacts(
        project=name,
        total_t=t(total),
        stages_t={g.key: t(g.total) for g in result.stage_rows},
        top_elements=[(g.label, t(g.total), pct(g.share)) for g in result.by_element[:top]],
        top_materials=[(g.label, t(g.total), pct(g.share)) for g in result.by_material[:top]],
        unverified_share_pct=pct(result.coverage.flagged_factor_share),
        intensity_kg_m2=(
            round(result.intensity_kgco2e_m2, 1) if result.intensity_kgco2e_m2 is not None else None
        ),
    )
    sc = breakdown.scenario
    if sc.applied:
        facts.swaps = [(s.title, t(s.saved_kgco2e), s.cost_delta_inr) for s in breakdown.steps]
        facts.scenario_t = t(sc.scenario_kgco2e)
        facts.saved_t = t(sc.saved_kgco2e)
        facts.saved_pct = pct(sc.saved_share)
        facts.cost_delta_inr = sc.cost_delta_inr
    return facts
