from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.engine import Assumptions, ProjectResult
from app.swap_engine import Scenario, SwapEvaluation


class CandidateOut(BaseModel):
    code: str
    material: str
    score: float


class LineItemOut(BaseModel):
    id: int
    position: int
    row_ref: str
    section: str
    description: str
    quantity: float
    unit: str
    element: str
    material_code: str | None
    material: str | None
    factor_status: str | None
    confidence: float
    low_confidence: bool
    match_method: str
    match_note: str
    candidates: list[CandidateOut]
    thickness_m: float | None
    user_edited: bool
    swap_code: str | None


class ProjectOut(BaseModel):
    id: str
    name: str
    filename: str
    created_at: datetime
    parse_warnings: list[str]
    assumptions: Assumptions
    matcher: str
    items: list[LineItemOut]


class LineItemPatch(BaseModel):
    """Fields the user may correct in the parse preview. Send only what changes."""

    model_config = ConfigDict(extra="forbid")

    material_code: str | None = None
    element: str | None = None
    quantity: float | None = Field(None, gt=0)
    unit: str | None = None
    thickness_m: float | None = Field(None, gt=0, le=2)
    clear_material: bool = False  # set true to exclude the line (material = none)


class ProjectPatch(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class SwapRequest(BaseModel):
    swap_code: str
    item_ids: list[int] | None = None  # None: every line the swap applies to


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    material: str
    category: str
    declared_unit: str
    kgco2e_per_unit: float
    status: str
    source: str


class FactorOut(MaterialOut):
    source_detail: str
    year: int | None
    region: str
    density_kg_m3: float | None
    default_thickness_m: float | None
    kg_per_m2: float | None
    kg_per_unit: float | None
    units_per_m3: float | None
    notes: str
    derivation: str


class ReferenceOut(BaseModel):
    factors: list[FactorOut]
    activity_factors: list[dict[str, Any]]
    category_defaults: list[dict[str, Any]]
    cost_rates: list[dict[str, Any]]
    swap_options: list[dict[str, Any]]
    elements: dict[str, str]


class SampleLine(BaseModel):
    description: str
    quantity: float
    unit: str
    material_code: str | None
    material: str | None
    confidence: float


class SampleShowcase(BaseModel):
    """Read-only sample calculation for the landing page: baseline and scenario."""

    name: str
    baseline: ProjectResult
    scenario_result: ProjectResult
    scenario: Scenario
    swaps: list[SwapEvaluation]
    lines: list[SampleLine]


class ScenarioStep(BaseModel):
    """One applied swap's share of the scenario, taken in turn (they add up to the total)."""

    code: str
    title: str
    lines: int
    saved_kgco2e: float
    cost_delta_inr: float | None


class ScenarioBreakdown(BaseModel):
    scenario: Scenario
    steps: list[ScenarioStep]


class SavedScenarioIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class SavedScenarioOut(BaseModel):
    id: int
    name: str
    created_at: datetime
    swaps: list[str]
    lines: int
    # Lines whose material changed since saving, so their swap no longer fits.
    stale_lines: int
    scenario: Scenario


class AIStatus(BaseModel):
    enabled: bool
    provider: str = "gemini"
    model: str


class MatchSuggestionOut(BaseModel):
    item_id: int
    row_ref: str
    material_code: str | None
    material: str | None
    reason: str


class AISummary(BaseModel):
    text: str
    model: str
    facts_checked: int
