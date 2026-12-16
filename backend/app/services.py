"""Glue between the database, parser, matcher and engine."""

import re
import uuid
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.conversion import ConversionError
from app.engine import Assumptions, EngineItem, ProjectResult, calculate_project
from app.matcher import LOW_CONFIDENCE, Matcher, build_matcher
from app.materials import Material
from app.models import CostRate, LineItem, Project, SwapOption
from app.parser import parse_boq
from app.reference import Reference, load_reference
from app.schemas import CandidateOut, LineItemOut, ProjectOut
from app.swap_engine import Scenario, SwapContext, SwapEvaluation, evaluate_swaps, scenario
from app.swaps import CostRateValue, Swap, substitute
from app.units import normalise_unit


class NotFound(LookupError):
    pass


_matcher_cache: dict[tuple[str, ...], Matcher] = {}


def get_matcher(materials: dict[str, Material]) -> Matcher:
    """Matchers are expensive to build (TF-IDF fit, maybe a model); cache per material set."""
    settings = get_settings()
    key = (settings.matcher, settings.embedding_model, *sorted(materials))
    if key not in _matcher_cache:
        _matcher_cache.clear()
        _matcher_cache[key] = build_matcher(materials, settings.matcher, settings.embedding_model)
    return _matcher_cache[key]


def load_swaps(session: Session) -> dict[str, Swap]:
    return {
        s.code: Swap(s.code, s.from_code, s.to_code, s.basis, s.title, s.caveat)
        for s in session.scalars(select(SwapOption).order_by(SwapOption.code))
    }


_COMPOUND = re.compile(
    r"\b(one|two|three|four|five|six|seven|eight|nine|ten|single|multi|double|\d+)"
    r"[ -](storey|storeyed|story|floor|bed|bedroom|room|bay)\b",
    re.IGNORECASE,
)


def title_from_filename(filename: str) -> str:
    """'three_storey_building.xlsx' -> 'Three-storey building'."""
    stem = re.sub(r"[_\s]+", " ", Path(filename).stem).strip()
    stem = _COMPOUND.sub(lambda m: f"{m.group(1)}-{m.group(2)}", stem)
    if not stem:
        return "Untitled BOQ"
    return stem[0].upper() + stem[1:]


def rename_project(session: Session, project: Project, name: str) -> Project:
    clean = " ".join(name.split())
    if not clean:
        raise ValueError("The project name cannot be empty.")
    project.name = clean[:200]
    session.commit()
    return project


def create_project(session: Session, filename: str, data: bytes, name: str = "") -> Project:
    parsed = parse_boq(filename, data)
    ref = load_reference(session)
    matcher = get_matcher(ref.materials)
    project = Project(
        id=str(uuid.uuid4()),
        name=name.strip() or title_from_filename(filename),
        filename=filename,
        assumptions=Assumptions().model_dump(),
        parse_warnings=parsed.warnings,
    )
    for pos, p in enumerate(parsed.items):
        res = matcher.match(p.description, p.unit, p.thickness_m)
        project.items.append(
            LineItem(
                position=pos,
                row_ref=p.row_ref,
                section=p.section,
                description=p.description,
                quantity=p.quantity,
                unit=p.unit,
                element=p.element,
                material_code=res.code,
                confidence=res.confidence,
                match_method=res.method,
                match_note=res.note,
                candidates=[{"code": c.code, "score": c.score} for c in res.candidates],
                thickness_m=p.thickness_m,
            )
        )
    session.add(project)
    session.commit()
    return project


def get_project(session: Session, project_id: str) -> Project:
    project = session.get(Project, project_id)
    if project is None:
        raise NotFound("Project not found.")
    return project


def get_item(session: Session, project_id: str, item_id: int) -> LineItem:
    item = session.get(LineItem, item_id)
    if item is None or item.project_id != project_id:
        raise NotFound("Line item not found.")
    return item


def item_out(item: LineItem, materials: dict[str, Material]) -> LineItemOut:
    m = materials.get(item.material_code or "")
    return LineItemOut(
        id=item.id,
        position=item.position,
        row_ref=item.row_ref,
        section=item.section,
        description=item.description,
        quantity=item.quantity,
        unit=item.unit,
        element=item.element,
        material_code=item.material_code,
        material=m.material if m else None,
        factor_status=m.status if m else None,
        confidence=item.confidence,
        low_confidence=item.material_code is None or item.confidence < LOW_CONFIDENCE,
        match_method=item.match_method,
        match_note=item.match_note,
        candidates=[
            CandidateOut(code=c["code"], material=materials[c["code"]].material, score=c["score"])
            for c in item.candidates
            if c["code"] in materials
        ],
        thickness_m=item.thickness_m,
        user_edited=item.user_edited,
        swap_code=item.swap_code,
    )


def project_out(project: Project, ref: Reference) -> ProjectOut:
    return ProjectOut(
        id=project.id,
        name=project.name,
        filename=project.filename,
        created_at=project.created_at,
        parse_warnings=project.parse_warnings,
        assumptions=Assumptions.model_validate(project.assumptions or {}),
        matcher=get_matcher(ref.materials).method,
        items=[item_out(i, ref.materials) for i in project.items],
    )


def update_item(
    session: Session,
    item: LineItem,
    *,
    material_code: str | None,
    clear_material: bool,
    element: str | None,
    quantity: float | None,
    unit: str | None,
    thickness_m: float | None,
    materials: dict[str, Material],
    elements: dict[str, str],
) -> LineItem:
    if clear_material:
        item.material_code = None
        item.swap_code = None
    elif material_code is not None:
        if material_code not in materials:
            raise ValueError(f"Unknown material '{material_code}'.")
        if material_code != item.material_code:
            item.swap_code = None
        item.material_code = material_code
        item.confidence = 1.0
        item.match_method = "user"
        item.match_note = ""
    if element is not None:
        if element not in elements:
            raise ValueError(f"Unknown element '{element}'.")
        item.element = element
    if quantity is not None:
        item.quantity = quantity
    if unit is not None:
        canonical, mult = normalise_unit(unit)
        if canonical is None:
            raise ValueError(f"Unit '{unit}' not recognised.")
        item.unit = canonical
        if mult != 1.0:
            item.quantity = item.quantity * mult
    if thickness_m is not None:
        item.thickness_m = thickness_m
    item.user_edited = True
    session.commit()
    return item


def engine_items(
    project: Project, ref: Reference, swaps: dict[str, Swap], apply_swaps: bool = True
) -> tuple[list[EngineItem], list[str]]:
    """Engine inputs for a project, with any applied swaps substituted."""
    out: list[EngineItem] = []
    problems: list[str] = []
    for li in project.items:
        e = EngineItem(li.id, li.description, li.element, li.quantity, li.unit,
                       li.material_code, li.thickness_m, li.confidence)  # fmt: skip
        if apply_swaps and li.swap_code and li.swap_code in swaps:
            try:
                e = substitute(e, swaps[li.swap_code], ref.materials)
            except ConversionError as exc:
                problems.append(f"Swap on line {li.row_ref} not applied: {exc}.")
        out.append(e)
    return out, problems


def compute_results(session: Session, project: Project, apply_swaps: bool = True) -> ProjectResult:
    ref = load_reference(session)
    items, _ = engine_items(project, ref, load_swaps(session), apply_swaps)
    assumptions = Assumptions.model_validate(project.assumptions or {})
    return calculate_project(items, ref.materials, ref.defaults, ref.activity, assumptions)


def set_swap(session: Session, project: Project, swap: Swap, item_ids: list[int] | None) -> int:
    lines = [li for li in project.items if li.material_code == swap.from_code]
    if item_ids is not None:
        wanted = set(item_ids)
        lines = [li for li in lines if li.id in wanted]
    for li in lines:
        li.swap_code = swap.code
    session.commit()
    return len(lines)


def clear_swap(session: Session, project: Project, swap_code: str) -> int:
    n = 0
    for li in project.items:
        if li.swap_code == swap_code:
            li.swap_code = None
            n += 1
    session.commit()
    return n


@lru_cache(maxsize=8)
def sample_bytes(name: str) -> bytes:
    path = get_settings().samples_dir / name
    if path.parent.resolve() != get_settings().samples_dir.resolve() or not path.is_file():
        raise NotFound("Sample not found.")
    return path.read_bytes()


def list_samples() -> list[str]:
    d = get_settings().samples_dir
    if not d.is_dir():
        return []
    return sorted(p.name for p in d.iterdir() if p.suffix in {".csv", ".xlsx", ".pdf"})


def load_costs(session: Session) -> dict[str, CostRateValue]:
    return {
        c.material_code: CostRateValue(c.material_code, c.unit, c.rate_inr, c.status)
        for c in session.scalars(select(CostRate))
    }


def swap_inputs(
    session: Session, project: Project
) -> tuple[list[EngineItem], dict[int, str], SwapContext]:
    ref = load_reference(session)
    swaps = load_swaps(session)
    base, _ = engine_items(project, ref, swaps, apply_swaps=False)
    applied = {li.id: li.swap_code for li in project.items if li.swap_code}
    ctx = SwapContext(ref, swaps, load_costs(session),
                      Assumptions.model_validate(project.assumptions or {}))  # fmt: skip
    return base, applied, ctx


def project_swaps(session: Session, project: Project) -> list[SwapEvaluation]:
    return evaluate_swaps(*swap_inputs(session, project))


def project_scenario(session: Session, project: Project) -> Scenario:
    return scenario(*swap_inputs(session, project))


def project_report(session: Session, project: Project, scheme: str) -> bytes:
    from app.models import ActivityFactor, CategoryDefault, EmissionFactor
    from app.report import build_report

    ref = load_reference(session)
    base, applied, ctx = swap_inputs(session, project)
    factor_rows = {
        f.code: {
            "material": f.material,
            "kgco2e_per_unit": f.kgco2e_per_unit,
            "declared_unit": f.declared_unit,
            "source": f.source,
            "source_detail": f.source_detail,
            "year": f.year,
            "region": f.region,
            "status": f.status,
        }
        for f in session.scalars(select(EmissionFactor))
    }
    defaults = [
        {"category": c.category, "a4_distance_km": c.a4_distance_km, "a4_mode": c.a4_mode,
         "a5_waste_rate": c.a5_waste_rate, "status": c.status}
        for c in session.scalars(select(CategoryDefault).order_by(CategoryDefault.category))
    ]  # fmt: skip
    activity = [
        {"description": a.description, "kgco2e_per_unit": a.kgco2e_per_unit, "unit": a.unit,
         "source": a.source, "source_detail": a.source_detail, "year": a.year,
         "region": a.region, "status": a.status}
        for a in session.scalars(select(ActivityFactor).order_by(ActivityFactor.code))
    ]  # fmt: skip
    return build_report(
        project_name=project.name,
        filename=project.filename,
        scheme=scheme,
        result=compute_results(session, project, apply_swaps=True),
        baseline=compute_results(session, project, apply_swaps=False),
        scenario=scenario(base, applied, ctx),
        swaps=evaluate_swaps(base, applied, ctx),
        materials=ref.materials,
        factor_rows=factor_rows,
        defaults=defaults,
        activity=activity,
        row_refs={li.id: li.row_ref for li in project.items},
    )


def sample_engine_items(
    ref: Reference, name: str
) -> tuple[list[EngineItem], list[tuple[str, float, str, str | None, float]]]:
    """Parse and match a bundled sample without storing it.

    Returns the engine items and, per line, (description, quantity, unit, matched code,
    match confidence) for display.
    """
    matcher = get_matcher(ref.materials)
    items: list[EngineItem] = []
    lines: list[tuple[str, float, str, str | None, float]] = []
    for n, p in enumerate(parse_boq(name, sample_bytes(name)).items):
        m = matcher.match(p.description, p.unit, p.thickness_m)
        items.append(EngineItem(n, p.description, p.element, p.quantity, p.unit, m.code,
                                p.thickness_m, m.confidence))  # fmt: skip
        lines.append((p.description, p.quantity, p.unit, m.code, m.confidence))
    return items, lines


def sample_showcase(session: Session, name: str, swap_codes: list[str]) -> dict[str, object]:
    """Baseline, scenario and line examples for a sample BOQ, with the named swaps applied
    to every line they fit. Read-only: nothing is written to the database."""
    ref = load_reference(session)
    swaps = load_swaps(session)
    unknown = [c for c in swap_codes if c not in swaps]
    if unknown:
        raise NotFound(f"Unknown swap: {', '.join(unknown)}.")
    base, lines = sample_engine_items(ref, name)
    applied: dict[int, str] = {}
    for code in swap_codes:
        for item in base:
            if item.material_code == swaps[code].from_code:
                applied[item.id] = code
    ctx = SwapContext(ref, swaps, load_costs(session), Assumptions())
    summary = scenario(base, applied, ctx)
    swapped: list[EngineItem] = []
    for item in base:
        swap_code = applied.get(item.id)
        try:
            swapped.append(substitute(item, swaps[swap_code], ref.materials) if swap_code else item)
        except ConversionError:
            swapped.append(item)
    return {
        "name": name,
        "baseline": calculate_project(base, ref.materials, ref.defaults, ref.activity),
        "scenario_result": calculate_project(swapped, ref.materials, ref.defaults, ref.activity),
        "scenario": summary,
        "swaps": [e for e in evaluate_swaps(base, applied, ctx) if e.code in swap_codes],
        "lines": [
            {
                "description": d,
                "quantity": q,
                "unit": u,
                "material_code": c,
                "material": ref.materials[c].material if c else None,
                "confidence": conf,
            }
            for d, q, u, c, conf in lines
        ],
    }
