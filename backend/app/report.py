"""PDF report section for a green-building submission (ReportLab, server-side).

The report states what was calculated, how, from which data, and what was left out. It
does not claim that any rating-system credit is achieved.
"""

import io
from datetime import UTC, datetime
from typing import Any
from xml.sax.saxutils import escape

from reportlab.graphics.charts.barcharts import HorizontalBarChart
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.engine import ProjectResult
from app.materials import Material
from app.swap_engine import Scenario, SwapEvaluation

INK = colors.HexColor("#1e1c18")
INK2 = colors.HexColor("#4a453c")
RULE = colors.HexColor("#cfc5b0")
ACCENT = colors.HexColor("#9c4221")
STAGE_COLORS = [colors.HexColor("#9c4221"), colors.HexColor("#2b6cb0"), colors.HexColor("#a8801a")]

SCHEMES: dict[str, dict[str, str]] = {
    "IGBC": {
        "name": "IGBC (Indian Green Building Council)",
        "framing": (
            "This section documents the embodied carbon of the building's materials, product "
            "and construction stages, to support materials-related documentation in an IGBC "
            "rating submission. Confirm which credit and evidence format the current IGBC "
            "rating system requires; this report does not by itself demonstrate any credit."
        ),
    },
    "GRIHA": {
        "name": "GRIHA (Green Rating for Integrated Habitat Assessment)",
        "framing": (
            "This section quantifies embodied carbon of construction materials (EN 15978 "
            "modules A1-A5) and the reduction from lower-carbon material choices, to support "
            "GRIHA documentation on low-embodied-energy and low-carbon materials. Confirm the "
            "current GRIHA criterion requirements; this report does not by itself demonstrate "
            "any criterion."
        ),
    },
    "LEED": {
        "name": "LEED (USGBC)",
        "framing": (
            "This section reports cradle-to-practical-completion global warming potential "
            "(modules A1-A5) and the reduction from material substitutions. The LEED whole-"
            "building life-cycle assessment option needs a full LCA over the building's "
            "service life (including stages B and C) across several impact categories using "
            "a compliant tool and dataset; this report covers only GWP for A1-A5 and is "
            "supporting evidence, not a compliant LCA."
        ),
    },
}


def _styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    body = ParagraphStyle(
        "body",
        parent=base["BodyText"],
        fontName="Helvetica",
        fontSize=9,
        leading=12.5,
        textColor=INK,
    )
    return {
        "title": ParagraphStyle(
            "title", parent=body, fontName="Times-Bold", fontSize=20, leading=24, spaceAfter=4
        ),
        "h2": ParagraphStyle(
            "h2",
            parent=body,
            fontName="Times-Bold",
            fontSize=13,
            leading=16,
            spaceBefore=12,
            spaceAfter=5,
        ),
        "body": body,
        "small": ParagraphStyle("small", parent=body, fontSize=7.5, leading=10, textColor=INK2),
        "cell": ParagraphStyle("cell", parent=body, fontSize=7.5, leading=9.5),
        "num": ParagraphStyle("num", parent=body, fontSize=7.5, leading=9.5, alignment=TA_RIGHT),
        "big": ParagraphStyle("big", parent=body, fontName="Times-Roman", fontSize=26, leading=32),
    }


def _t(kg: float, digits: int = 1) -> str:
    return f"{kg / 1000:,.{digits}f}"


def _rs(v: float | None) -> str:
    if v is None:
        return "n/a"
    sign = "-" if v < 0 else "+" if v > 0 else ""
    return f"{sign}Rs {abs(v):,.0f}"


def _table(
    rows: list[list[Any]], widths: list[float], num_cols: set[int], total_row: bool = False
) -> Table:
    t = Table(rows, colWidths=widths, repeatRows=1)
    style = [
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 7),
        ("TEXTCOLOR", (0, 0), (-1, 0), INK2),
        ("FONT", (0, 1), (-1, -1), "Helvetica", 7.5),
        ("LINEBELOW", (0, 0), (-1, 0), 0.9, INK),
        ("LINEBELOW", (0, 1), (-1, -1), 0.3, RULE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]
    for c in num_cols:
        style.append(("ALIGN", (c, 0), (c, -1), "RIGHT"))
    if total_row:
        style += [
            ("LINEABOVE", (0, -1), (-1, -1), 0.9, INK),
            ("FONT", (0, -1), (-1, -1), "Helvetica-Bold", 7.5),
        ]
    t.setStyle(TableStyle(style))
    return t


def _element_chart(result: ProjectResult, width: float) -> Drawing:
    groups = list(reversed(result.by_element))
    h = 30 + 16 * len(groups)
    d = Drawing(width, h + 46)
    ch = HorizontalBarChart()
    ch.x, ch.y, ch.width, ch.height = 120, 22, width - 140, h
    ch.data = [
        [g.a1a3 / 1000 for g in groups],
        [g.a4 / 1000 for g in groups],
        [g.a5 / 1000 for g in groups],
    ]
    ch.categoryAxis.categoryNames = [g.label for g in groups]
    ch.categoryAxis.labels.fontName = "Helvetica"
    ch.categoryAxis.labels.fontSize = 7
    ch.categoryAxis.labels.boxAnchor = "e"
    ch.categoryAxis.style = "stacked"
    ch.valueAxis.valueMin = 0
    ch.valueAxis.labels.fontName = "Helvetica"
    ch.valueAxis.labels.fontSize = 7
    ch.valueAxis.strokeColor = INK2
    ch.categoryAxis.strokeColor = INK2
    ch.barWidth = 9
    ch.groupSpacing = 6
    for i, c in enumerate(STAGE_COLORS):
        ch.bars[i].fillColor = c
        ch.bars[i].strokeColor = colors.white
        ch.bars[i].strokeWidth = 0.6
    d.add(ch)
    d.add(
        String(
            120 + (width - 140) / 2,
            4,
            "Embodied carbon (tCO2e)",
            fontName="Helvetica",
            fontSize=7,
            fillColor=INK2,
            textAnchor="middle",
        )
    )
    x = 120
    for label, c in zip(
        ("A1-A3 Product", "A4 Transport", "A5 Construction"), STAGE_COLORS, strict=True
    ):
        d.add(Rect(x, h + 30, 7, 7, fillColor=c, strokeColor=None))
        d.add(String(x + 10, h + 31, label, fontName="Helvetica", fontSize=7, fillColor=INK2))
        x += 85
    return d


def build_report(
    *,
    project_name: str,
    filename: str,
    scheme: str,
    result: ProjectResult,
    baseline: ProjectResult,
    scenario: Scenario,
    swaps: list[SwapEvaluation],
    materials: dict[str, Material],
    factor_rows: dict[str, dict[str, Any]],
    defaults: list[dict[str, Any]],
    activity: list[dict[str, Any]],
    row_refs: dict[int, str] | None = None,
    generated: datetime | None = None,
) -> bytes:
    s = _styles()
    sch = SCHEMES[scheme]
    generated = generated or datetime.now(UTC)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"Embodied carbon - {project_name}",
        author="CarbonBOQ",
    )
    width = A4[0] - 32 * mm
    P = Paragraph
    story: list[Any] = []

    story += [
        P(f"Embodied carbon assessment: {escape(project_name)}", s["title"]),
        P(
            f"Report section for {escape(sch['name'])} &middot; source BOQ "
            f"<i>{escape(filename)}</i> &middot; generated {generated:%d %b %Y}",
            s["small"],
        ),
        Spacer(1, 8),
        P(escape(sch["framing"]), s["body"]),
    ]

    # Summary
    st = result.stages
    story.append(P("1. Summary", s["h2"]))
    head = [
        P(f'{_t(result.total_kgco2e)} <font size="13">tCO2e</font>', s["big"]),
        P(
            "Embodied carbon, EN 15978 modules A1-A5"
            + (
                f"<br/><b>{result.intensity_kgco2e_m2:,.0f} kgCO<sub>2</sub>e/m<super>2</super>"
                f"</b> of built-up area ({result.assumptions.built_up_area_m2:,.0f} m<super>2"
                "</super>)"
                if result.intensity_kgco2e_m2 is not None
                else ""
            ),
            s["body"],
        ),
    ]
    story.append(
        Table(
            [head],
            colWidths=[70 * mm, width - 70 * mm],
            style=[("VALIGN", (0, 0), (-1, -1), "MIDDLE")],
        )
    )
    story.append(Spacer(1, 6))
    total = result.total_kgco2e or 1.0
    stage_rows = [
        ["Stage", "Covers", "tCO2e", "Share"],
        [
            "A1-A3",
            "Raw materials, transport to factory, manufacturing",
            _t(st.a1a3, 2),
            f"{st.a1a3 / total:.1%}",
        ],
        ["A4", "Transport, factory gate to site", _t(st.a4, 2), f"{st.a4 / total:.1%}"],
        ["A5", "Construction: material wastage", _t(st.a5w, 2), f"{st.a5w / total:.1%}"],
        ["A5", "Construction: site energy", _t(st.a5s, 2), f"{st.a5s / total:.1%}"],
        ["Total", "", _t(result.total_kgco2e, 2), "100.0%"],
    ]
    story.append(_table(stage_rows, [18 * mm, width - 58 * mm, 22 * mm, 18 * mm], {2, 3}, True))
    cov = result.coverage
    story += [
        Spacer(1, 5),
        P(
            f"{cov.calculated} of {cov.items} BOQ lines calculated; "
            f"{cov.out_of_scope} out of scope (site work with no permanent material); "
            f"{cov.unmatched} not matched and excluded; {cov.errors} not convertible; "
            f"{cov.low_confidence} calculated on a low-confidence match. "
            f"{cov.flagged_factor_share:.0%} of the total rests on emission factors marked "
            "<i>needs verification</i> (see section 6).",
            s["small"],
        ),
    ]

    # By element
    story.append(P("2. By building element", s["h2"]))
    story.append(_element_chart(result, width))
    el_rows = [["Element", "A1-A3 t", "A4 t", "A5 t", "Total t", "Share"]]
    for g in result.by_element:
        el_rows.append([g.label, _t(g.a1a3), _t(g.a4), _t(g.a5), _t(g.total), f"{g.share:.1%}"])
    story.append(_table(el_rows, [width - 100 * mm] + [20 * mm] * 5, {1, 2, 3, 4, 5}))

    # Scenario
    story.append(P("3. Lower-carbon material scenario", s["h2"]))
    if scenario.applied:
        applied = [e for e in swaps if e.code in scenario.applied]
        co2 = "tCO<sub>2</sub>e"
        n_sub = len(applied)
        story.append(
            P(
                f"Baseline (materials as in the BOQ): <b>{_t(baseline.total_kgco2e)} {co2}</b>. "
                f"Proposed, with {n_sub} substitution(s): <b>"
                f"{_t(scenario.scenario_kgco2e)} {co2}</b>. Reduction: <b>"
                f"{_t(scenario.saved_kgco2e)} t ({scenario.saved_share:.1%})</b>. "
                f"Indicative supply cost change: <b>{_rs(scenario.cost_delta_inr)}</b>.",
                s["body"],
            )
        )
        rows = [["Substitution", "Lines", "Saves t", "Cost change", "Caveat"]]
        for e in applied:
            rows.append(
                [
                    P(escape(f"{e.from_material} -> {e.to_material}"), s["cell"]),
                    str(len(e.applied_item_ids)),
                    _t(e.saved_kgco2e),
                    _rs(e.cost_delta_inr),
                    P(escape(e.caveat), s["cell"]),
                ]
            )
        story += [
            Spacer(1, 4),
            _table(rows, [62 * mm, 12 * mm, 18 * mm, 24 * mm, width - 116 * mm], {1, 2, 3}),
        ]
        story.append(
            P(
                "Each saving is measured against the baseline through the full A1-A5 "
                "calculation. Cost changes use indicative supply rates (not a published "
                "schedule) and exclude labour and design changes.",
                s["small"],
            )
        )
    else:
        story.append(
            P("No substitutions were applied. Available options, ranked by saving:", s["body"])
        )
        rows = [["Substitution", "Saves t", "Of total", "Cost change"]]
        for e in swaps[:8]:
            rows.append(
                [
                    P(escape(e.title), s["cell"]),
                    _t(e.saved_kgco2e),
                    f"{e.saved_share:.1%}",
                    _rs(e.cost_delta_inr),
                ]
            )
        if len(rows) > 1:
            story += [
                Spacer(1, 4),
                _table(rows, [width - 66 * mm, 20 * mm, 20 * mm, 26 * mm], {1, 2, 3}),
            ]

    # Line items
    story.append(PageBreak())
    story.append(P("4. Line items", s["h2"]))
    rows = [["Ref", "Description", "Material", "Qty", "A1-A3 kg", "A4 kg", "A5w kg", "Total kg"]]
    for r in sorted(result.items, key=lambda r: r.total, reverse=True):
        mat = r.material or "(not matched)"
        if r.status != "ok":
            mat = f"{mat} [{r.status.replace('_', ' ')}]"
        rows.append(
            [
                (row_refs or {}).get(r.id, str(r.id)),
                P(escape(r.description), s["cell"]),
                P(escape(mat), s["cell"]),
                f"{r.quantity:,.2f} {r.unit}",
                f"{r.a1a3:,.0f}",
                f"{r.a4:,.0f}",
                f"{r.a5w:,.0f}",
                f"{r.total:,.0f}",
            ]
        )
    story.append(
        _table(
            rows,
            [9 * mm, 52 * mm, 44 * mm, 19 * mm, 16 * mm, 13 * mm, 13 * mm, width - 166 * mm],
            {3, 4, 5, 6, 7},
        )
    )
    story.append(
        P(
            "Line totals exclude A5 site energy, which is reported at project level. "
            "Ref is the item number in the uploaded BOQ.",
            s["small"],
        )
    )

    # Method
    story.append(P("5. Method and assumptions", s["h2"]))
    for text in (
        "Standard: EN 15978 (building level) using EN 15804-style product data. Scope: modules "
        "A1-A3 (product), A4 (transport to site) and A5 (construction). Use stage (B), end of "
        "life (C) and benefits beyond the boundary (D) are not included. Biogenic carbon is "
        "excluded.",
        "A1-A3 = BOQ quantity converted to the factor's declared unit x emission factor. "
        "Volumes, areas and counts are converted with each material's density, thickness "
        "(taken from the BOQ description where stated) or mass per unit.",
        "A4 = mass (t) x assumed distance (km) x road freight factor (kgCO2e/t.km).",
        "A5 wastage = WR/(1-WR) x (A1-A3 + A4), where WR is the wastage rate for the material "
        "category (the wasted material is also produced and delivered).",
        escape(result.site_energy_note),
    ):
        story.append(P(text, s["body"]))
        story.append(Spacer(1, 2))
    rows = [["Category", "A4 distance km", "A4 mode", "A5 wastage", "Status"]]
    for d in defaults:
        if d["category"] == "excluded":
            continue
        rows.append(
            [
                d["category"],
                f"{d['a4_distance_km']:g}",
                d["a4_mode"],
                f"{d['a5_waste_rate']:.0%}",
                d["status"],
            ]
        )
    story += [
        Spacer(1, 3),
        _table(rows, [40 * mm, 28 * mm, 30 * mm, 24 * mm, width - 122 * mm], {1, 3}),
    ]

    # Data sources
    used = sorted({r.material_code for r in result.items if r.status == "ok" and r.material_code})
    story.append(P("6. Emission factors used", s["h2"]))
    rows = [["Material", "Factor", "Source", "Year / region", "Status"]]
    for code in used:
        f = factor_rows[code]
        rows.append(
            [
                P(escape(f["material"]), s["cell"]),
                f"{f['kgco2e_per_unit']:g} /{f['declared_unit']}",
                P(escape(f"{f['source']}. {f['source_detail']}"), s["cell"]),
                P(escape(f"{f['year'] or ''} {f['region']}"), s["cell"]),
                f["status"].replace("_", " "),
            ]
        )
    for a in activity:
        rows.append(
            [
                P(escape(a["description"]), s["cell"]),
                f"{a['kgco2e_per_unit']:g} /{a['unit']}",
                P(escape(f"{a['source']}. {a['source_detail']}"), s["cell"]),
                P(escape(f"{a['year'] or ''} {a['region']}"), s["cell"]),
                a["status"].replace("_", " "),
            ]
        )
    story.append(_table(rows, [42 * mm, 22 * mm, 66 * mm, 22 * mm, width - 152 * mm], {1}))

    # Limitations
    excluded = [r for r in result.items if r.status in {"unmatched", "error"}]
    lim = [
        "Factors marked <i>needs verification</i> were recalled from the named source, derived "
        "from assumed mix designs, or are regional proxies (mainly UK/global data). They must "
        "be checked against the source or replaced with Indian EPDs before this figure is "
        "relied on.",
        "Concrete factors are derived from assumed cementitious contents, not from the "
        "project's mix designs or the supplier's EPD.",
        "Mortar in masonry is not counted unless it is a separate BOQ line.",
        "MEP services and lump-sum items without quantities are not assessed.",
    ]
    if excluded:
        lim.append(
            "Lines excluded from the total: "
            + "; ".join(escape(f"{r.description[:60]} ({r.quantity:g} {r.unit})") for r in excluded)
            + "."
        )
    story.append(
        KeepTogether([P("7. Limitations", s["h2"])] + [P(f"&bull; {t}", s["body"]) for t in lim])
    )

    def footer(canvas: Any, doc_: Any) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(INK2)
        canvas.drawString(16 * mm, 9 * mm, f"CarbonBOQ - {project_name[:60]} - {scheme}")
        canvas.drawRightString(A4[0] - 16 * mm, 9 * mm, f"Page {doc_.page}")
        canvas.setStrokeColor(ACCENT)
        canvas.setLineWidth(1.2)
        canvas.line(16 * mm, A4[1] - 10 * mm, A4[0] - 16 * mm, A4[1] - 10 * mm)
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()
