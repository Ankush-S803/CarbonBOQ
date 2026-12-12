"""Swap engine: carbon saved vs cost change for each applicable substitution.

Each swap is evaluated against the project *baseline* (no swaps) by running the full
engine twice, so A4 transport, A5 wastage and the A5 site-energy share all move with the
material, not only A1-A3. Cost change is supply cost after minus before, using the cost
table (indicative rates, flagged). A negative cost delta means the swap saves money.
"""

from dataclasses import dataclass

from pydantic import BaseModel

from app.conversion import ConversionError
from app.engine import Assumptions, EngineItem, calculate_project
from app.reference import Reference
from app.swaps import CostRateValue, Swap, line_cost, substitute


class SwapEvaluation(BaseModel):
    code: str
    title: str
    caveat: str
    from_code: str
    to_code: str
    from_material: str
    to_material: str
    basis: str
    item_ids: list[int]
    applied_item_ids: list[int]
    baseline_kgco2e: float  # whole project, no swaps
    swapped_kgco2e: float  # whole project, this swap only
    saved_kgco2e: float
    saved_share: float  # of the baseline project total
    cost_before_inr: float | None
    cost_after_inr: float | None
    cost_delta_inr: float | None  # after - before; negative = cheaper
    inr_per_tco2e: float | None  # cost delta per tonne saved (abatement cost)
    factor_status: str  # verification status of the replacement material's factor
    cost_status: str  # ok | indicative | missing
    problems: list[str]


class Scenario(BaseModel):
    baseline_kgco2e: float
    scenario_kgco2e: float
    saved_kgco2e: float
    saved_share: float
    cost_delta_inr: float | None
    applied: list[str]
    problems: list[str]


@dataclass
class SwapContext:
    ref: Reference
    swaps: dict[str, Swap]
    costs: dict[str, CostRateValue]
    assumptions: Assumptions


def _total(items: list[EngineItem], ctx: SwapContext) -> float:
    r = ctx.ref
    return calculate_project(
        items, r.materials, r.defaults, r.activity, ctx.assumptions
    ).total_kgco2e


def _cost_delta(
    pairs: list[tuple[EngineItem, EngineItem]], ctx: SwapContext
) -> tuple[float | None, float | None, str, list[str]]:
    before = after = 0.0
    status = "ok"
    problems: list[str] = []
    for old, new in pairs:
        assert old.material_code and new.material_code
        r_old = ctx.costs.get(old.material_code)
        r_new = ctx.costs.get(new.material_code)
        if r_old is None or r_new is None:
            return None, None, "missing", ["No cost rate for one side of this swap."]
        try:
            before += line_cost(old, ctx.ref.materials[old.material_code], r_old)
            after += line_cost(new, ctx.ref.materials[new.material_code], r_new)
        except ConversionError as exc:
            return None, None, "missing", [f"Cost unit conversion failed: {exc}."]
        if "needs_verification" in (r_old.status, r_new.status):
            status = "indicative"
    return before, after, status, problems


def evaluate_swaps(
    base_items: list[EngineItem], applied: dict[int, str], ctx: SwapContext
) -> list[SwapEvaluation]:
    """base_items: lines without swaps. applied: line id -> swap code currently applied."""
    baseline = _total(base_items, ctx)
    out: list[SwapEvaluation] = []
    for swap in ctx.swaps.values():
        targets = [i for i in base_items if i.material_code == swap.from_code]
        if not targets:
            continue
        problems: list[str] = []
        pairs: list[tuple[EngineItem, EngineItem]] = []
        for t in targets:
            try:
                pairs.append((t, substitute(t, swap, ctx.ref.materials)))
            except ConversionError as exc:
                problems.append(f"Line '{t.description[:40]}' cannot be swapped: {exc}.")
        replaced = {new.id: new for _, new in pairs}
        swapped = _total([replaced.get(i.id, i) for i in base_items], ctx)
        saved = baseline - swapped
        before, after, cost_status, cost_problems = _cost_delta(pairs, ctx)
        delta = after - before if before is not None and after is not None else None
        out.append(
            SwapEvaluation(
                code=swap.code,
                title=swap.title,
                caveat=swap.caveat,
                from_code=swap.from_code,
                to_code=swap.to_code,
                from_material=ctx.ref.materials[swap.from_code].material,
                to_material=ctx.ref.materials[swap.to_code].material,
                basis=swap.basis,
                item_ids=[t.id for t in targets],
                applied_item_ids=[t.id for t in targets if applied.get(t.id) == swap.code],
                baseline_kgco2e=baseline,
                swapped_kgco2e=swapped,
                saved_kgco2e=saved,
                saved_share=saved / baseline if baseline else 0.0,
                cost_before_inr=before,
                cost_after_inr=after,
                cost_delta_inr=delta,
                inr_per_tco2e=(delta / (saved / 1000)) if delta is not None and saved > 0 else None,
                factor_status=ctx.ref.materials[swap.to_code].status,
                cost_status=cost_status,
                problems=problems + cost_problems,
            )
        )
    out.sort(key=lambda e: e.saved_kgco2e, reverse=True)
    return out


def scenario(base_items: list[EngineItem], applied: dict[int, str], ctx: SwapContext) -> Scenario:
    """All currently applied swaps together, against the baseline."""
    baseline = _total(base_items, ctx)
    new_items: list[EngineItem] = []
    pairs: list[tuple[EngineItem, EngineItem]] = []
    problems: list[str] = []
    for item in base_items:
        code = applied.get(item.id)
        if code and code in ctx.swaps:
            try:
                new = substitute(item, ctx.swaps[code], ctx.ref.materials)
                pairs.append((item, new))
                new_items.append(new)
                continue
            except ConversionError as exc:
                problems.append(f"Line '{item.description[:40]}' not swapped: {exc}.")
        new_items.append(item)
    total = _total(new_items, ctx)
    before, after, _, cost_problems = _cost_delta(pairs, ctx) if pairs else (0.0, 0.0, "ok", [])
    return Scenario(
        baseline_kgco2e=baseline,
        scenario_kgco2e=total,
        saved_kgco2e=baseline - total,
        saved_share=(baseline - total) / baseline if baseline else 0.0,
        cost_delta_inr=(after - before) if before is not None and after is not None else None,
        applied=sorted({c for c in applied.values() if c}),
        problems=problems + cost_problems,
    )
