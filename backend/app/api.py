"""HTTP API. All routes are under /api."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai import AIError, GeminiClient, get_client
from app.assist import MatchLine, explain_results, suggest_matches, summary_facts
from app.config import get_settings
from app.db import get_session
from app.elements import ELEMENTS
from app.engine import Assumptions, ProjectResult, calculate_project
from app.models import ActivityFactor, CategoryDefault, CostRate, EmissionFactor, SwapOption
from app.parser import ParseError
from app.reference import load_reference
from app.report import SCHEMES
from app.scenarios import (
    apply_saved,
    delete_saved,
    export_csv,
    export_xlsx,
    list_saved,
    save_current,
    scenario_breakdown,
)
from app.schemas import (
    AIStatus,
    AISummary,
    FactorOut,
    LineItemOut,
    LineItemPatch,
    MatchSuggestionOut,
    MaterialOut,
    ProjectOut,
    ProjectPatch,
    ReferenceOut,
    SampleShowcase,
    SavedScenarioIn,
    SavedScenarioOut,
    ScenarioBreakdown,
    SwapRequest,
)
from app.services import (
    NotFound,
    clear_swap,
    compute_results,
    create_project,
    get_item,
    get_project,
    item_out,
    list_samples,
    load_swaps,
    project_out,
    project_report,
    project_scenario,
    project_swaps,
    rename_project,
    sample_bytes,
    sample_engine_items,
    sample_showcase,
    set_swap,
    update_item,
)
from app.swap_engine import Scenario, SwapEvaluation

router = APIRouter(prefix="/api")
DB = Annotated[Session, Depends(get_session)]
AI = Annotated[GeminiClient | None, Depends(get_client)]
AI_OFF = "AI assist is off on this server."


def _404(exc: NotFound) -> HTTPException:
    return HTTPException(status_code=404, detail=str(exc))


def _row(obj: Any, fields: list[str]) -> dict[str, Any]:
    return {f: getattr(obj, f) for f in fields}


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/materials", response_model=list[MaterialOut])
def materials(db: DB) -> list[EmissionFactor]:
    return list(db.scalars(select(EmissionFactor).order_by(EmissionFactor.category,
                                                           EmissionFactor.code)))  # fmt: skip


@router.get("/reference", response_model=ReferenceOut)
def reference(db: DB) -> ReferenceOut:
    factors = db.scalars(select(EmissionFactor).order_by(EmissionFactor.category,
                                                         EmissionFactor.code))  # fmt: skip
    return ReferenceOut(
        factors=[FactorOut.model_validate(f) for f in factors],
        activity_factors=[
            _row(a, ["code", "description", "unit", "kgco2e_per_unit", "source", "source_detail",
                     "year", "region", "status", "notes"])
            for a in db.scalars(select(ActivityFactor).order_by(ActivityFactor.code))
        ],
        category_defaults=[
            _row(c, ["category", "a4_distance_km", "a4_mode", "a5_waste_rate", "source",
                     "status", "notes"])
            for c in db.scalars(select(CategoryDefault).order_by(CategoryDefault.category))
        ],
        cost_rates=[
            _row(c, ["material_code", "unit", "rate_inr", "basis", "source", "year", "region",
                     "status"])
            for c in db.scalars(select(CostRate).order_by(CostRate.material_code))
        ],
        swap_options=[
            _row(s, ["code", "from_code", "to_code", "basis", "title", "caveat"])
            for s in db.scalars(select(SwapOption).order_by(SwapOption.code))
        ],
        elements=ELEMENTS,
    )  # fmt: skip


@router.get("/samples")
def samples() -> list[str]:
    return list_samples()


@router.get("/samples/{name}")
def sample_file(name: str) -> FileResponse:
    if name not in list_samples():
        raise HTTPException(status_code=404, detail="Sample not found.")
    return FileResponse(get_settings().samples_dir / name, filename=name)


@router.post("/samples/{name}/project", response_model=ProjectOut, status_code=201)
def project_from_sample(name: str, db: DB) -> ProjectOut:
    if name not in list_samples():
        raise HTTPException(status_code=404, detail="Sample not found.")
    project = create_project(db, name, sample_bytes(name))
    return project_out(project, load_reference(db))


@router.get("/sample-result", response_model=ProjectResult)
def sample_result(db: DB, name: str = "three_storey_building.xlsx") -> ProjectResult:
    """Calculate a sample BOQ live (not stored) for the landing page."""
    if name not in list_samples():
        raise HTTPException(status_code=404, detail="Sample not found.")
    ref = load_reference(db)
    items, _ = sample_engine_items(ref, name)
    return calculate_project(items, ref.materials, ref.defaults, ref.activity)


DEMO_SWAPS = "M25_GGBS,BRICK_AAC"


@router.get("/sample-scenario", response_model=SampleShowcase)
def sample_scenario(
    db: DB, name: str = "three_storey_building.xlsx", swaps: str = DEMO_SWAPS
) -> dict[str, object]:
    """Sample baseline against the named swaps (comma-separated codes), calculated live.

    Read-only: nothing is stored. Defaults to the demo pair, M25 to 50% GGBS and clay
    brick to AAC block, on the three-storey sample."""
    if name not in list_samples():
        raise HTTPException(status_code=404, detail="Sample not found.")
    codes = [c.strip() for c in swaps.split(",") if c.strip()]
    try:
        return sample_showcase(db, name, codes)
    except NotFound as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/projects", response_model=ProjectOut, status_code=201)
async def upload(
    db: DB, file: Annotated[UploadFile, File()], name: Annotated[str, Form()] = ""
) -> ProjectOut:
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"File is larger than "
                            f"{get_settings().max_upload_mb} MB.")  # fmt: skip
    try:
        project = create_project(db, file.filename or "upload", data, name)
    except ParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return project_out(project, load_reference(db))


@router.get("/projects/{project_id}", response_model=ProjectOut)
def read_project(project_id: str, db: DB) -> ProjectOut:
    try:
        return project_out(get_project(db, project_id), load_reference(db))
    except NotFound as exc:
        raise _404(exc) from exc


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def patch_project(project_id: str, body: ProjectPatch, db: DB) -> ProjectOut:
    try:
        project = rename_project(db, get_project(db, project_id), body.name)
    except NotFound as exc:
        raise _404(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return project_out(project, load_reference(db))


@router.patch("/projects/{project_id}/items/{item_id}", response_model=LineItemOut)
def patch_item(project_id: str, item_id: int, patch: LineItemPatch, db: DB) -> LineItemOut:
    ref = load_reference(db)
    try:
        item = get_item(db, project_id, item_id)
        item = update_item(db, item, **patch.model_dump(), materials=ref.materials,
                           elements=ELEMENTS)  # fmt: skip
    except NotFound as exc:
        raise _404(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return item_out(item, ref.materials)


@router.put("/projects/{project_id}/assumptions", response_model=Assumptions)
def put_assumptions(project_id: str, body: Assumptions, db: DB) -> Assumptions:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    project.assumptions = body.model_dump()
    db.commit()
    return body


@router.get("/projects/{project_id}/results", response_model=ProjectResult)
def results(project_id: str, db: DB, baseline: bool = False) -> ProjectResult:
    """Results with applied swaps; ?baseline=true ignores swaps."""
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    return compute_results(db, project, apply_swaps=not baseline)


@router.get("/projects/{project_id}/swaps", response_model=list[SwapEvaluation])
def swaps(project_id: str, db: DB) -> list[SwapEvaluation]:
    """Every applicable swap, ranked by carbon saved, with the cost change."""
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    return project_swaps(db, project)


@router.get("/projects/{project_id}/scenario", response_model=Scenario)
def project_scenario_route(project_id: str, db: DB) -> Scenario:
    """The swaps currently applied, together, against the baseline."""
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    return project_scenario(db, project)


@router.post("/projects/{project_id}/swaps")
def apply_swap(project_id: str, body: SwapRequest, db: DB) -> dict[str, int]:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    options = load_swaps(db)
    if body.swap_code not in options:
        raise HTTPException(status_code=404, detail="Unknown swap.")
    return {"applied": set_swap(db, project, options[body.swap_code], body.item_ids)}


@router.delete("/projects/{project_id}/swaps/{swap_code}")
def remove_swap(project_id: str, swap_code: str, db: DB) -> dict[str, int]:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    return {"removed": clear_swap(db, project, swap_code)}


@router.get("/projects/{project_id}/report.pdf")
def report(project_id: str, db: DB, scheme: str = "IGBC") -> Response:
    """PDF report section for IGBC, GRIHA or LEED documentation."""
    scheme = scheme.upper()
    if scheme not in SCHEMES:
        raise HTTPException(status_code=422, detail=f"Scheme must be one of {', '.join(SCHEMES)}.")
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    pdf = project_report(db, project, scheme)
    safe = "".join(c if c.isalnum() else "_" for c in project.name.lower())[:60] or "project"
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="carbonboq_{safe}_{scheme}.pdf"'},
    )


def _project(db: Session, project_id: str) -> Any:
    try:
        return get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc


def _filename(name: str) -> str:
    return "".join(c if c.isalnum() else "_" for c in name.lower())[:60] or "project"


def _attachment(name: str, ext: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="carbonboq_{_filename(name)}.{ext}"'}


@router.get("/projects/{project_id}/scenario/steps", response_model=ScenarioBreakdown)
def scenario_steps(project_id: str, db: DB) -> ScenarioBreakdown:
    """The applied scenario with each swap's step; the steps add up to the saving."""
    return scenario_breakdown(db, _project(db, project_id))


@router.get("/projects/{project_id}/scenarios", response_model=list[SavedScenarioOut])
def saved_scenarios(project_id: str, db: DB) -> list[SavedScenarioOut]:
    return list_saved(db, _project(db, project_id))


@router.post("/projects/{project_id}/scenarios", response_model=SavedScenarioOut, status_code=201)
def save_scenario(project_id: str, body: SavedScenarioIn, db: DB) -> SavedScenarioOut:
    """Save the swaps applied now under a name (up to three per project)."""
    project = _project(db, project_id)
    try:
        return save_current(db, project, body.name)
    except OverflowError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post(
    "/projects/{project_id}/scenarios/{scenario_id}/apply", response_model=SavedScenarioOut
)
def apply_scenario(project_id: str, scenario_id: int, db: DB) -> SavedScenarioOut:
    project = _project(db, project_id)
    try:
        return apply_saved(db, project, scenario_id)
    except NotFound as exc:
        raise _404(exc) from exc


@router.delete("/projects/{project_id}/scenarios/{scenario_id}", status_code=204)
def remove_scenario(project_id: str, scenario_id: int, db: DB) -> Response:
    project = _project(db, project_id)
    try:
        delete_saved(db, project, scenario_id)
    except NotFound as exc:
        raise _404(exc) from exc
    return Response(status_code=204)


@router.get("/projects/{project_id}/export.csv")
def export_lines_csv(project_id: str, db: DB) -> Response:
    """Line results and the scenario summary as CSV (UTF-8 with BOM, opens in Excel)."""
    project = _project(db, project_id)
    return Response(
        export_csv(db, project),
        media_type="text/csv; charset=utf-8",
        headers=_attachment(project.name, "csv"),
    )


@router.get("/projects/{project_id}/export.xlsx")
def export_lines_xlsx(project_id: str, db: DB) -> Response:
    """Line results and the scenario summary as an Excel workbook (two sheets)."""
    project = _project(db, project_id)
    return Response(
        export_xlsx(db, project),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=_attachment(project.name, "xlsx"),
    )


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: str, db: DB) -> Response:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    db.delete(project)
    db.commit()
    return Response(status_code=204)


@router.get("/ai/status", response_model=AIStatus)
def ai_status(client: AI) -> AIStatus:
    model = client.model if client else (get_settings().gemini_model or "auto")
    return AIStatus(enabled=client is not None, model=model)


def _ai(client: GeminiClient | None) -> GeminiClient:
    if client is None:
        raise HTTPException(503, AI_OFF)
    return client


@router.post("/projects/{project_id}/ai/suggest", response_model=list[MatchSuggestionOut])
def ai_suggest(project_id: str, db: DB, client: AI) -> list[MatchSuggestionOut]:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    gemini = _ai(client)
    lines = [
        MatchLine(
            i.id, i.row_ref, i.description, i.unit, i.material_code, i.confidence, i.user_edited
        )  # fmt: skip
        for i in project.items
    ]
    try:
        found = suggest_matches(gemini, lines, load_reference(db).materials)
    except AIError as exc:
        raise HTTPException(502, str(exc)) from exc
    return [MatchSuggestionOut(**vars(s)) for s in found]


@router.post("/projects/{project_id}/ai/summary", response_model=AISummary)
def ai_summary(project_id: str, db: DB, client: AI) -> AISummary:
    try:
        project = get_project(db, project_id)
    except NotFound as exc:
        raise _404(exc) from exc
    gemini = _ai(client)
    facts = summary_facts(
        project.name, compute_results(db, project), scenario_breakdown(db, project)
    )
    try:
        text = explain_results(gemini, facts)
    except AIError as exc:
        raise HTTPException(502, str(exc)) from exc
    return AISummary(text=text, model=gemini.model, facts_checked=len(facts.values()))
