"""Scenario steps, saved scenarios and spreadsheet exports for a project.

Everything here reuses the engine and swap engine as they are: no factor or formula lives
in this module.
"""

import csv
import io
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import LineItem, Project, SavedScenario
from app.schemas import SavedScenarioOut, ScenarioBreakdown, ScenarioStep
from app.services import NotFound, compute_results, load_swaps, swap_inputs
from app.swap_engine import Scenario, scenario

MAX_SAVED = 3


def scenario_breakdown(session: Session, project: Project) -> ScenarioBreakdown:
    """The applied scenario, and each swap's step in it.

    Swaps are added one at a time in code order; each step is the change in the project
    total (and supply cost) when that swap joins the ones before it, so the steps add up
    exactly to the scenario's saving and cost change.
    """
    base, applied, ctx = swap_inputs(session, project)
    full = scenario(base, applied, ctx)
    steps: list[ScenarioStep] = []
    prev = scenario(base, {}, ctx)
    for code in full.applied:
        upto = set(full.applied[: full.applied.index(code) + 1])
        cur = scenario(base, {i: c for i, c in applied.items() if c in upto}, ctx)
        cost = (
            cur.cost_delta_inr - prev.cost_delta_inr
            if cur.cost_delta_inr is not None and prev.cost_delta_inr is not None
            else None
        )
        steps.append(
            ScenarioStep(
                code=code,
                title=ctx.swaps[code].title,
                lines=sum(1 for c in applied.values() if c == code),
                saved_kgco2e=prev.scenario_kgco2e - cur.scenario_kgco2e,
                cost_delta_inr=cost,
            )
        )
        prev = cur
    return ScenarioBreakdown(scenario=full, steps=steps)


def _fitting(
    project: Project, assignments: dict[str, str], swaps: dict[str, Any]
) -> dict[int, str]:
    """Assignments that still fit: the line exists and still has the swap's material."""
    by_id = {li.id: li for li in project.items}
    out: dict[int, str] = {}
    for key, code in assignments.items():
        li = by_id.get(int(key))
        if li is not None and code in swaps and li.material_code == swaps[code].from_code:
            out[li.id] = code
    return out


def _saved_out(session: Session, project: Project, s: SavedScenario) -> SavedScenarioOut:
    base, _, ctx = swap_inputs(session, project)
    fits = _fitting(project, s.assignments, ctx.swaps)
    summary: Scenario = scenario(base, fits, ctx)
    return SavedScenarioOut(
        id=s.id,
        name=s.name,
        created_at=s.created_at,
        swaps=summary.applied,
        lines=len(fits),
        stale_lines=len(s.assignments) - len(fits),
        scenario=summary,
    )


def _get_saved(session: Session, project: Project, scenario_id: int) -> SavedScenario:
    s = session.get(SavedScenario, scenario_id)
    if s is None or s.project_id != project.id:
        raise NotFound("Saved scenario not found.")
    return s


def list_saved(session: Session, project: Project) -> list[SavedScenarioOut]:
    rows = session.scalars(
        select(SavedScenario)
        .where(SavedScenario.project_id == project.id)
        .order_by(SavedScenario.created_at, SavedScenario.id)
    )
    return [_saved_out(session, project, s) for s in rows]


def save_current(session: Session, project: Project, name: str) -> SavedScenarioOut:
    """Store the swaps applied now under a name. At most MAX_SAVED per project."""
    name = " ".join(name.split())[:80]
    if not name:
        raise ValueError("Give the scenario a name.")
    count = len(
        list(
            session.scalars(select(SavedScenario.id).where(SavedScenario.project_id == project.id))
        )
    )
    if count >= MAX_SAVED:
        raise OverflowError(f"A project keeps up to {MAX_SAVED} scenarios. Delete one first.")
    assignments = {str(li.id): li.swap_code for li in project.items if li.swap_code}
    if not assignments:
        raise ValueError("Apply at least one swap before saving a scenario.")
    s = SavedScenario(project_id=project.id, name=name, assignments=assignments)
    session.add(s)
    session.commit()
    return _saved_out(session, project, s)


def delete_saved(session: Session, project: Project, scenario_id: int) -> None:
    session.delete(_get_saved(session, project, scenario_id))
    session.commit()


def apply_saved(session: Session, project: Project, scenario_id: int) -> SavedScenarioOut:
    """Make a saved scenario the project's applied swaps (lines that no longer fit are left)."""
    s = _get_saved(session, project, scenario_id)
    fits = _fitting(project, s.assignments, load_swaps(session))
    for li in project.items:
        li.swap_code = fits.get(li.id)
    session.commit()
    return _saved_out(session, project, s)


# --- Exports -------------------------------------------------------------------------

LINE_HEADER = [
    "Ref", "Section", "Description", "BOQ quantity", "BOQ unit", "Element", "Material code",
    "Material", "Factor status", "Swap applied", "Declared quantity", "Declared unit",
    "A1-A3 kgCO2e", "A4 kgCO2e", "A5 waste kgCO2e", "Line total kgCO2e", "Status", "Note",
]  # fmt: skip


def export_rows(session: Session, project: Project) -> tuple[list[list[Any]], list[list[Any]]]:
    """(line rows, summary rows) for the CSV and XLSX exports, swaps applied."""
    result = compute_results(session, project, apply_swaps=True)
    breakdown = scenario_breakdown(session, project)
    items: dict[int, LineItem] = {li.id: li for li in project.items}
    lines: list[list[Any]] = []
    for r in result.items:
        li = items[r.id]
        lines.append([
            li.row_ref, li.section, r.description, r.quantity, r.unit, r.element,
            r.material_code or "", r.material or "", r.factor_status or "", li.swap_code or "",
            round(r.declared_quantity, 4), r.declared_unit or "", round(r.a1a3, 2),
            round(r.a4, 2), round(r.a5w, 2), round(r.total, 2), r.status, r.message,
        ])  # fmt: skip
    s = result.stages
    sc = breakdown.scenario
    intensity = result.intensity_kgco2e_m2
    cost = round(sc.cost_delta_inr) if sc.cost_delta_inr is not None else "no rate"
    flagged = round(result.coverage.flagged_factor_share, 4)
    summary: list[list[Any]] = [
        ["Project", project.name],
        ["Source file", project.filename],
        ["Scope", "EN 15978 modules A1-A5 (cradle to practical completion)"],
        ["A1-A3 kgCO2e", round(s.a1a3, 1)],
        ["A4 kgCO2e", round(s.a4, 1)],
        ["A5 waste kgCO2e", round(s.a5w, 1)],
        ["A5 site energy kgCO2e (whole project, not in line totals)", round(s.a5s, 1)],
        ["Total A1-A5 kgCO2e", round(result.total_kgco2e, 1)],
        ["Intensity kgCO2e/m2", round(intensity, 1) if intensity else "no area given"],
        ["Share of total on factors marked needs_verification", flagged],
        ["Baseline (no swaps) kgCO2e", round(sc.baseline_kgco2e, 1)],
        ["With applied swaps kgCO2e", round(sc.scenario_kgco2e, 1)],
        ["Saved kgCO2e", round(sc.saved_kgco2e, 1)],
        ["Saved share of baseline", round(sc.saved_share, 4)],
        ["Supply cost change INR (indicative rates)", cost],
        ["Swaps applied", ", ".join(sc.applied) or "none"],
    ]  # fmt: skip
    for step in breakdown.steps:
        summary.append([
            f"Swap {step.code}: saved kgCO2e / cost change INR",
            round(step.saved_kgco2e, 1),
            round(step.cost_delta_inr) if step.cost_delta_inr is not None else "no rate",
        ])  # fmt: skip
    summary.append([
        "Note",
        "Cost rates are indicative, not a published schedule. Factors marked "
        "needs_verification must be checked against their source before any submission.",
    ])  # fmt: skip
    return lines, summary


_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def _safe(row: list[Any]) -> list[Any]:
    """Text from an uploaded BOQ must not run as a spreadsheet formula (CSV injection)."""
    return [f"'{v}" if isinstance(v, str) and v.startswith(_FORMULA_START) else v for v in row]


def export_csv(session: Session, project: Project) -> bytes:
    lines, summary = export_rows(session, project)
    lines = [_safe(r) for r in lines]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(LINE_HEADER)
    w.writerows(lines)
    w.writerow([])
    w.writerow(["Summary"])
    w.writerows(summary)
    # UTF-8 with BOM so Excel opens the units and names correctly.
    return buf.getvalue().encode("utf-8-sig")


def export_xlsx(session: Session, project: Project) -> bytes:
    lines, summary = export_rows(session, project)
    lines = [_safe(r) for r in lines]
    wb = Workbook()
    ws = wb.active
    assert ws is not None
    ws.title = "Lines"
    ws.append(LINE_HEADER)
    for row in lines:
        ws.append(row)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    ws.freeze_panes = "A2"
    for col, width in zip(
        "ABCDEFGHIJKLMNOPQR",
        [6, 18, 48, 10, 8, 14, 16, 36, 16, 14, 12, 10, 12, 10, 12, 14, 12, 40],
        strict=True,
    ):
        ws.column_dimensions[col].width = width
    sm = wb.create_sheet("Summary")
    for row in summary:
        sm.append(row)
    sm.column_dimensions["A"].width = 56
    sm.column_dimensions["B"].width = 22
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
