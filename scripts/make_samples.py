"""Generate the sample BOQs in samples/. Run with the backend venv:

    backend/.venv/bin/python scripts/make_samples.py

Quantities are realistic for the building types described but belong to no real project.
"""

import csv
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

OUT = Path(__file__).resolve().parent.parent / "samples"

# --- 1. Small residential: G+1 house, about 150 m2 built-up. Clean CSV.
SMALL = [
    ("1", "Earthwork in excavation for foundation in all kinds of soil", "cum", 62),
    ("2", "PCC 1:4:8 below footings, 100 mm thick", "cum", 4.2),
    ("3", "RCC M20 in isolated footings and plinth beams", "cum", 14.5),
    ("4", "RCC M20 in columns, beams, lintels and slabs", "cum", 38.6),
    ("5", "TMT Fe500D reinforcement steel including binding wire", "kg", 5650),
    ("6", "Burnt clay brick masonry 230 mm thick in CM 1:6", "cum", 52.0),
    ("7", "Half brick masonry 115 mm thick in CM 1:4 for partitions", "sqm", 86),
    ("8", "Internal cement plaster 12 mm thick in CM 1:6", "sqm", 610),
    ("9", "External cement plaster 20 mm thick in CM 1:4", "sqm", 240),
    ("10", "Vitrified tile flooring 600x600 mm", "sqm", 128),
    ("11", "Acrylic emulsion paint, two coats over primer", "sqm", 610),
    ("12", "Aluminium sliding windows with 5 mm glass", "sqm", 18),
    ("13", "Flush door shutters 35 mm thick", "sqm", 16),
]

# --- 2. Three-storey building: G+2 RCC frame, about 900 m2. Formatted Excel with sections.
THREE = [
    ("SUBSTRUCTURE", None),
    ("1.1", ("Earthwork in excavation for foundations in all soils including disposal", "Cum", 420)),
    ("1.2", ("PCC 1:4:8 (M7.5) below footings, 100 mm thick", "Cum", 28)),
    ("1.3", ("RCC M25 design mix in footings, ready mix concrete", "Cum", 85)),
    ("1.4", ("RCC M25 in plinth beams", "Cum", 22)),
    ("1.5", ("TMT Fe500D reinforcement in foundations and plinth beams", "MT", 9.8)),
    ("1.6", ("Brick masonry in foundation and plinth in CM 1:6", "Cum", 36)),
    ("1.7", ("Sand filling in plinth in layers, watered and compacted", "Cum", 140)),
    ("1.8", ("Anti-termite treatment to foundations and plinth", "Sqm", 300)),
    ("1.9", ("Damp proof course 40 mm thick PCC 1:2:4", "Sqm", 62)),
    ("SUPERSTRUCTURE", None),
    ("2.1", ("RCC M25 in columns up to roof level", "Cum", 48)),
    ("2.2", ("RCC M25 in beams and lintels", "Cum", 96)),
    ("2.3", ("RCC M25 in slabs 150 mm thick", "Cum", 135)),
    ("2.4", ("RCC M25 in staircase waist slab and steps", "Cum", 12)),
    ("2.5", ("TMT Fe500D reinforcement in superstructure", "MT", 33.5)),
    ("2.6", ("Centering and shuttering for columns, beams and slabs", "Sqm", 2650)),
    ("MASONRY", None),
    ("3.1", ("Burnt clay brick masonry 230 mm thick in CM 1:6 in superstructure", "Cum", 245)),
    ("3.2", ("Half brick masonry 115 mm thick in CM 1:4 for partitions", "Sqm", 820)),
    ("FINISHES", None),
    ("4.1", ("Internal cement plaster 12 mm thick in CM 1:6", "Sqm", 3900)),
    ("4.2", ("External cement plaster 20 mm thick in CM 1:4 with waterproofing compound", "Sqm", 1350)),
    ("4.3", ("Vitrified tile flooring 600x600 mm laid on CM 1:4 bed", "Sqm", 760)),
    ("4.4", ("Ceramic glazed wall tiles in toilets and kitchen dado", "Sqm", 280)),
    ("4.5", ("Kota stone 25 mm thick in staircase treads and risers", "Sqm", 85)),
    ("4.6", ("Acrylic emulsion paint, two coats over primer, internal", "Sqm", 3900)),
    ("4.7", ("Exterior weather coat paint, two coats", "Sqm", 1350)),
    ("ROOF AND WATERPROOFING", None),
    ("5.1", ("APP modified bitumen waterproofing membrane 4 mm on terrace", "Sqm", 310)),
    ("DOORS AND WINDOWS", None),
    ("6.1", ("Aluminium sliding windows, powder coated", "Sqm", 165)),
    ("6.2", ("Clear float glass 5 mm thick for windows", "Sqm", 165)),
    ("6.3", ("Flush door shutters 35 mm thick, both faces laminated", "Sqm", 95)),
    ("6.4", ("Sal wood door frames (chowkhat)", "Cum", 2.4)),
    ("6.5", ("Structural steel for staircase railing and window grills", "MT", 1.8)),
    ("EXTERNAL WORKS", None),
    ("7.1", ("Concrete paver blocks 80 mm thick in driveway", "Sqm", 180)),
    ("ELECTRICAL", None),
    ("8.1", ("Internal electrical wiring complete", "LS", 1)),
]

# --- 3. Messy: odd units, imperial quantities, wrapped descriptions, subtotals, typos.
MESSY = [
    ["", "ABC Builders - Estimate (Rev 3)", "", "", "", ""],
    ["", "Project: Row houses, Phase 1", "", "", "", ""],
    [],
    ["Sl.No.", "Particulars", "Qty.", "Unit", "Rate (Rs)", "Amount"],
    ["", "Part A - Civil Works", "", "", "", ""],
    ["1", "Excavation in ordinary soil", "1,850", "cft", "", ""],
    ["2", "P.C.C. 1:3:6 in foundation bed", "12.5 cum", "", "", ""],
    ["3", "R.C.C. work M-25 grade in footing, column,", "", "", "", ""],
    ["", "beam and slab incl. shuttering", "64.00", "Cu.M.", "", ""],
    ["4", "Steel reinforcment TMT Fe 500", "7,420", "Kgs", "", ""],
    ["5", "Cement OPC 53 grade for masonry & plaster", "410", "Bags", "", ""],
    ["6", "AAC block masonry 200 mm thk", "1,240", "sft", "", ""],
    ["7", "Fly ash bricks 230mm wall", "18500", "Nos.", "", ""],
    ["7a", "R.C.C. in lintels and chajja", "3.20", "cum", "", ""],
    ["", "Sub Total Part A", "", "", "", "12,45,000"],
    ["", "Part B - Finishing", "", "", "", ""],
    ["8", "Gypsum plaster 8mm on walls", "2,600", "SFT", "", ""],
    ["9", "Granite flooring 18 mm", "95", "Sq.m", "", ""],
    ["10", "Misc. items as directed", "1", "Job", "", ""],
    ["11", "Plumbing & sanitary", "-", "LS", "", ""],
    ["12", "UPVC windows", "22", "Sqmt", "", ""],
    ["", "Total", "", "", "", "18,90,500"],
]


def write_small() -> None:
    with (OUT / "small_residential.csv").open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["Item No", "Description", "Unit", "Quantity"])
        for row in SMALL:
            w.writerow(row)


def write_small_pdf() -> None:
    doc = SimpleDocTemplate(str(OUT / "small_residential.pdf"), pagesize=A4)
    styles = getSampleStyleSheet()
    data = [["Item", "Description", "Unit", "Quantity"]]
    data += [[r, Paragraph(d, styles["BodyText"]), u, f"{q:g}"] for r, d, u, q in SMALL]
    table = Table(data, colWidths=[30, 330, 45, 60], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("ALIGN", (3, 1), (3, -1), "RIGHT"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    doc.build(
        [Paragraph("Bill of Quantities - G+1 residence", styles["Heading2"]), Spacer(1, 8), table]
    )


def write_three() -> None:
    wb = Workbook()
    ws = wb.active
    assert ws is not None
    ws.title = "BOQ"
    ws["A1"] = "BILL OF QUANTITIES"
    ws["A1"].font = Font(bold=True, size=13)
    ws["A2"] = "Proposed G+2 residential building, RCC frame, approx. 900 m2 built-up area"
    ws.append([])
    ws.append(["S.No", "Description of Item", "Unit", "Qty", "Rate (Rs)", "Amount (Rs)"])
    for c in ws[4]:
        c.font = Font(bold=True)
    for ref, body in THREE:
        if body is None:
            ws.append(["", ref])
            ws.cell(ws.max_row, 2).font = Font(bold=True)
        else:
            desc, unit, qty = body
            ws.append([ref, desc, unit, qty])
    ws.column_dimensions["B"].width = 70
    for row in ws.iter_rows(min_row=5):
        row[1].alignment = Alignment(wrap_text=True)
    notes = wb.create_sheet("Notes")
    notes["A1"] = "Rates to be filled by tenderer. Quantities are approximate."
    wb.save(OUT / "three_storey_building.xlsx")


def write_messy() -> None:
    wb = Workbook()
    cover = wb.active
    assert cover is not None
    cover.title = "Cover"
    cover["A1"] = "Estimate cover sheet"
    ws = wb.create_sheet("Estimate")
    for row in MESSY:
        ws.append(row)
    wb.save(OUT / "messy_boq.xlsx")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    write_small()
    write_small_pdf()
    write_three()
    write_messy()
    print("samples written to", OUT)
