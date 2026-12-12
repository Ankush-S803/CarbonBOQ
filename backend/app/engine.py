"""EN 15978 embodied-carbon calculation, product and construction stages (A1-A5).

Per line item:
    A1-A3 = quantity (converted to the factor's declared unit) x factor
    A4    = mass [t] x distance [km] x mode factor [kgCO2e/t.km]
    A5w   = WF x (A1-A3 + A4),  WF = WR / (1 - WR)
            (wastage factor from wastage rate WR, RICS WLCA method: the wasted material
            must also be produced and delivered)
Project level:
    A5s   = site energy. Either a stated percentage of A1-A3 (default), or metered
            electricity [kWh] x CEA grid factor + diesel [l] x diesel factor.

Stages B, C and D are out of scope. Biogenic carbon is excluded.
"""

from collections import defaultdict
from dataclasses import dataclass

from pydantic import BaseModel, Field

from app.conversion import ConversionError, convert, to_kg
from app.elements import ELEMENTS
from app.materials import Material

DEFAULT_SITE_ENERGY_PCT = 0.02


class Assumptions(BaseModel):
    """User-adjustable assumptions. Every field is shown in the UI and the report."""

    site_energy_method: str = Field("percent", pattern="^(percent|metered)$")
    site_energy_pct: float = Field(DEFAULT_SITE_ENERGY_PCT, ge=0, le=0.5)
    site_electricity_kwh: float = Field(0.0, ge=0)
    site_diesel_litres: float = Field(0.0, ge=0)
    a4_distance_overrides: dict[str, float] = Field(default_factory=dict)
    a5_waste_overrides: dict[str, float] = Field(default_factory=dict)
    built_up_area_m2: float | None = Field(None, gt=0)  # for kgCO2e/m2 intensity


@dataclass(frozen=True)
class CategoryDefaults:
    category: str
    a4_distance_km: float
    a4_mode: str
    a5_waste_rate: float


@dataclass(frozen=True)
class EngineItem:
    id: int
    description: str
    element: str
    quantity: float
    unit: str
    material_code: str | None
    thickness_m: float | None = None
    confidence: float = 1.0


class ItemResult(BaseModel):
    id: int
    description: str
    element: str
    quantity: float
    unit: str
    material_code: str | None
    material: str | None
    status: str  # ok | unmatched | out_of_scope | error
    message: str = ""
    factor_status: str | None = None
    declared_quantity: float = 0.0
    declared_unit: str | None = None
    mass_kg: float = 0.0
    a1a3: float = 0.0
    a4: float = 0.0
    a5w: float = 0.0
    total: float = 0.0  # A1-A3 + A4 + A5w (site energy A5s is project-level)
    a4_distance_km: float = 0.0
    a5_waste_rate: float = 0.0


class StageTotals(BaseModel):
    a1a3: float
    a4: float
    a5w: float
    a5s: float

    @property
    def a5(self) -> float:
        return self.a5w + self.a5s

    @property
    def total(self) -> float:
        return self.a1a3 + self.a4 + self.a5w + self.a5s


class GroupTotal(BaseModel):
    key: str
    label: str
    a1a3: float
    a4: float
    a5: float
    total: float
    share: float


class Coverage(BaseModel):
    items: int
    calculated: int
    out_of_scope: int
    unmatched: int
    errors: int
    low_confidence: int
    flagged_factor_share: float  # share of total from needs_verification factors


class ProjectResult(BaseModel):
    total_kgco2e: float
    intensity_kgco2e_m2: float | None
    stages: StageTotals
    stage_rows: list[GroupTotal]
    by_element: list[GroupTotal]
    by_material: list[GroupTotal]
    items: list[ItemResult]
    coverage: Coverage
    assumptions: Assumptions
    site_energy_note: str


def calculate_item(
    item: EngineItem,
    materials: dict[str, Material],
    defaults: dict[str, CategoryDefaults],
    mode_factors: dict[str, float],
    assumptions: Assumptions,
) -> ItemResult:
    base = dict(
        id=item.id,
        description=item.description,
        element=item.element,
        quantity=item.quantity,
        unit=item.unit,
        material_code=item.material_code,
    )
    if item.material_code is None or item.material_code not in materials:
        return ItemResult(**base, material=None, status="unmatched",
                          message="No material assigned; excluded from totals.")  # fmt: skip
    m = materials[item.material_code]
    if m.is_out_of_scope:
        return ItemResult(**base, material=m.material, status="out_of_scope",
                          message="No permanent material (A1-A3 = 0).",
                          factor_status=m.status)  # fmt: skip
    try:
        declared_qty = convert(item.quantity, item.unit, m.declared_unit, m, item.thickness_m)
        mass = to_kg(item.quantity, item.unit, m, item.thickness_m)
    except ConversionError as exc:
        return ItemResult(**base, material=m.material, status="error",
                          message=f"Unit conversion failed: {exc}.",
                          factor_status=m.status)  # fmt: skip
    cat = defaults[m.category]
    distance = assumptions.a4_distance_overrides.get(m.category, cat.a4_distance_km)
    waste = assumptions.a5_waste_overrides.get(m.category, cat.a5_waste_rate)
    a1a3 = declared_qty * m.kgco2e_per_unit
    a4 = mass / 1000.0 * distance * mode_factors[cat.a4_mode]
    wf = waste / (1.0 - waste) if waste < 1 else 0.0
    a5w = wf * (a1a3 + a4)
    return ItemResult(
        **base,
        material=m.material,
        status="ok",
        factor_status=m.status,
        declared_quantity=declared_qty,
        declared_unit=m.declared_unit,
        mass_kg=mass,
        a1a3=a1a3,
        a4=a4,
        a5w=a5w,
        total=a1a3 + a4 + a5w,
        a4_distance_km=distance,
        a5_waste_rate=waste,
    )


def _group(
    rows: list[tuple[str, str, float, float, float]], grand_total: float
) -> list[GroupTotal]:
    acc: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
    labels: dict[str, str] = {}
    for key, label, a1a3, a4, a5 in rows:
        acc[key][0] += a1a3
        acc[key][1] += a4
        acc[key][2] += a5
        labels[key] = label
    out = [
        GroupTotal(
            key=k,
            label=labels[k],
            a1a3=v[0],
            a4=v[1],
            a5=v[2],
            total=sum(v),
            share=(sum(v) / grand_total) if grand_total else 0.0,
        )
        for k, v in acc.items()
    ]
    out.sort(key=lambda g: g.total, reverse=True)
    return out


def calculate_project(
    items: list[EngineItem],
    materials: dict[str, Material],
    defaults: dict[str, CategoryDefaults],
    activity_factors: dict[str, float],
    assumptions: Assumptions | None = None,
    low_confidence_threshold: float = 0.6,
) -> ProjectResult:
    assumptions = assumptions or Assumptions()
    results = [calculate_item(i, materials, defaults, activity_factors, assumptions) for i in items]
    ok = [r for r in results if r.status == "ok"]
    a1a3 = sum(r.a1a3 for r in ok)
    a4 = sum(r.a4 for r in ok)
    a5w = sum(r.a5w for r in ok)
    if assumptions.site_energy_method == "metered":
        a5s = (
            assumptions.site_electricity_kwh * activity_factors["GRID_INDIA"]
            + assumptions.site_diesel_litres * activity_factors["DIESEL"]
        )
        note = (
            f"Site energy (A5) from metered use: {assumptions.site_electricity_kwh:,.0f} kWh x "
            f"{activity_factors['GRID_INDIA']} kgCO2e/kWh (CEA grid) + "
            f"{assumptions.site_diesel_litres:,.0f} l diesel x {activity_factors['DIESEL']} "
            "kgCO2e/l."
        )
    else:
        a5s = assumptions.site_energy_pct * a1a3
        note = (
            f"Site energy (A5) estimated as {assumptions.site_energy_pct:.1%} of A1-A3. This is "
            "a CarbonBOQ assumption, not a published rate; enter metered kWh and diesel to "
            "replace it."
        )
    stages = StageTotals(a1a3=a1a3, a4=a4, a5w=a5w, a5s=a5s)
    total = stages.total

    # Site energy is allocated to elements and materials pro rata to A1-A3 so that
    # the breakdowns add up to the project total.
    def a5_of(r: ItemResult) -> float:
        return r.a5w + (a5s * r.a1a3 / a1a3 if a1a3 else 0.0)

    by_element = _group(
        [(r.element, ELEMENTS.get(r.element, r.element), r.a1a3, r.a4, a5_of(r)) for r in ok],
        total,
    )
    by_material = _group(
        [(r.material_code or "", r.material or "", r.a1a3, r.a4, a5_of(r)) for r in ok], total
    )
    stage_rows = [
        GroupTotal(key="A1-A3", label="A1-A3 Product", a1a3=a1a3, a4=0, a5=0, total=a1a3,
                   share=a1a3 / total if total else 0),
        GroupTotal(key="A4", label="A4 Transport to site", a1a3=0, a4=a4, a5=0, total=a4,
                   share=a4 / total if total else 0),
        GroupTotal(key="A5", label="A5 Construction (waste + site energy)", a1a3=0, a4=0,
                   a5=a5w + a5s, total=a5w + a5s, share=(a5w + a5s) / total if total else 0),
    ]  # fmt: skip
    flagged = sum(a5_of(r) + r.a1a3 + r.a4 for r in ok if r.factor_status == "needs_verification")
    by_id = {i.id: i for i in items}
    coverage = Coverage(
        items=len(results),
        calculated=len(ok),
        out_of_scope=sum(r.status == "out_of_scope" for r in results),
        unmatched=sum(r.status == "unmatched" for r in results),
        errors=sum(r.status == "error" for r in results),
        low_confidence=sum(
            1
            for r in results
            if r.status in {"ok", "out_of_scope"}
            and by_id[r.id].confidence < low_confidence_threshold
        ),
        flagged_factor_share=flagged / total if total else 0.0,
    )
    area = assumptions.built_up_area_m2
    return ProjectResult(
        total_kgco2e=total,
        intensity_kgco2e_m2=total / area if area else None,
        stages=stages,
        stage_rows=stage_rows,
        by_element=by_element,
        by_material=by_material,
        items=results,
        coverage=coverage,
        assumptions=assumptions,
        site_energy_note=note,
    )
