import io

import pytest
from openpyxl import Workbook

from app.elements import classify_element
from app.parser import ParseError, extract_thickness_m, parse_boq, parse_number
from tests.samples import sample_bytes


def _xlsx(rows: list[list[object]]) -> bytes:
    wb = Workbook()
    ws = wb.active
    assert ws is not None
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@pytest.mark.parametrize(
    ("raw", "value"),
    [("1,250.50", 1250.5), ("1,25,000", 125000.0), (" 12 ", 12.0), (7, 7.0), ("-", None),
     ("", None), ("abc", None), (None, None)],
)  # fmt: skip
def test_parse_number(raw: object, value: float | None) -> None:
    assert parse_number(raw) == value


@pytest.mark.parametrize(
    ("desc", "m"),
    [
        ("Internal cement plaster 12 mm thick in CM 1:6", 0.012),
        ("AAC block masonry 200 mm thk", 0.2),
        ("Thickness 150 mm slab", 0.15),
        ("Half brick masonry in CM 1:4", 0.115),
        ("Granite flooring 18 mm", 0.018),
        ("Vitrified tile flooring 600x600 mm", None),
        ("RCC M25 in columns", None),
    ],
)
def test_thickness_extraction(desc: str, m: float | None) -> None:
    assert extract_thickness_m(desc) == m


def test_small_residential_csv() -> None:
    res = parse_boq("small_residential.csv", sample_bytes("small_residential.csv"))
    assert len(res.items) == 13
    first = res.items[0]
    assert first.description.startswith("Earthwork in excavation")
    assert (first.quantity, first.unit) == (62.0, "m3")
    rebar = res.items[4]
    assert (rebar.quantity, rebar.unit, rebar.element) == (5650.0, "kg", "structure")
    assert res.warnings == []


def test_pdf_gives_same_items_as_csv() -> None:
    csv_items = parse_boq("a.csv", sample_bytes("small_residential.csv")).items
    pdf_items = parse_boq("a.pdf", sample_bytes("small_residential.pdf")).items
    assert [(i.description, i.quantity, i.unit) for i in pdf_items] == [
        (i.description, i.quantity, i.unit) for i in csv_items
    ]


def test_three_storey_sections_and_elements() -> None:
    res = parse_boq("three_storey_building.xlsx", sample_bytes("three_storey_building.xlsx"))
    assert res.source == "Sheet 'BOQ'"  # the Notes sheet is ignored
    assert len(res.items) == 32
    by_ref = {i.row_ref: i for i in res.items}
    assert by_ref["1.3"].section == "SUBSTRUCTURE"
    assert by_ref["1.3"].element == "foundation"
    assert by_ref["2.1"].element == "structure"  # "up to roof level" is not roofing
    assert by_ref["2.6"].element == "structure"  # shuttering is not a door shutter
    assert by_ref["2.5"].unit == "t" and by_ref["2.5"].quantity == 33.5
    assert by_ref["3.2"].thickness_m == 0.115
    assert by_ref["4.2"].element == "finishes"
    assert by_ref["5.1"].element == "roofing"
    assert by_ref["6.1"].element == "doors_windows"
    assert by_ref["8.1"].unit == "ls"


def test_messy_boq() -> None:
    res = parse_boq("messy_boq.xlsx", sample_bytes("messy_boq.xlsx"))
    by_ref = {i.row_ref: i for i in res.items}
    # Title block skipped, header found on row 4 of the second sheet.
    assert res.source == "Sheet 'Estimate'"
    # cft converted to m3: 1850 x 0.0283168 = 52.386
    assert by_ref["1"].unit == "m3"
    assert by_ref["1"].quantity == pytest.approx(52.386, abs=0.001)
    # Quantity and unit written together in one cell.
    assert (by_ref["2"].quantity, by_ref["2"].unit) == (12.5, "m3")
    # Item 3 wraps over two rows and keeps its item number.
    assert by_ref["3"].description.startswith("R.C.C. work M-25")
    assert by_ref["3"].description.endswith("incl. shuttering")
    assert by_ref["3"].quantity == 64.0
    assert by_ref["5"].unit == "bag"
    assert by_ref["7"].unit == "nos" and by_ref["7"].quantity == 18500
    # Subtotal/total rows are not items; a dash quantity is reported, not guessed.
    assert not any("total" in i.description.lower() for i in res.items)
    assert "11" not in by_ref
    assert any("row 20" in w and "'-'" in w for w in res.warnings)
    assert any("cft converted" in w for w in res.warnings)


def test_headerless_sheet_columns_are_guessed() -> None:
    data = _xlsx([["1", "RCC M25 in slab", "cum", 20], ["2", "Brickwork in CM 1:6", "cum", 40]])
    res = parse_boq("x.xlsx", data)
    assert [(i.quantity, i.unit) for i in res.items] == [(20.0, "m3"), (40.0, "m3")]
    assert any("guessed" in w for w in res.warnings)


def test_unknown_unit_is_kept_and_warned() -> None:
    data = b"Description,Qty,Unit\nTMT bars,12,bundles\n"
    res = parse_boq("x.csv", data)
    assert res.items[0].unit == "unknown"
    assert "bundles" in res.warnings[0]


def test_semicolon_csv_and_latin1() -> None:
    data = "Description;Quantity;Unit\nCiment façade plaster;100;sqm\n".encode("latin-1")
    res = parse_boq("x.csv", data)
    assert res.items[0].quantity == 100 and res.items[0].unit == "m2"


@pytest.mark.parametrize(
    ("name", "data", "msg"),
    [
        ("x.csv", b"", "empty"),
        ("x.docx", b"abc", "Unsupported"),
        ("x.xls", b"abc", ".xls"),
        ("x.xlsx", b"not a zip", "Excel"),
        ("x.csv", b"Description,Quantity\nGeneral notes,\n", "No line items"),
    ],
)
def test_bad_files_raise_readable_errors(name: str, data: bytes, msg: str) -> None:
    with pytest.raises(ParseError, match=msg):
        parse_boq(name, data)


def test_scanned_pdf_is_rejected_with_advice() -> None:
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.rect(10, 10, 100, 100)  # drawing only, no text
    c.save()
    with pytest.raises(ParseError, match="scanned"):
        parse_boq("scan.pdf", buf.getvalue())


def test_pdf_free_text_lines() -> None:
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(40, 800, "BOQ for boundary wall")
    c.drawString(40, 780, "1 Brick masonry in CM 1:6 18.5 cum")
    c.drawString(40, 760, "2 TMT Fe500 reinforcement 1,250 kg")
    c.save()
    res = parse_boq("wall.pdf", buf.getvalue())
    assert [(i.quantity, i.unit) for i in res.items] == [(18.5, "m3"), (1250.0, "kg")]
    assert res.items[0].description == "Brick masonry in CM 1:6"


def test_element_classifier_uses_section_then_description() -> None:
    assert classify_element("RCC M25 in footings", "SUPERSTRUCTURE") == "foundation"
    assert classify_element("Brick masonry 230 mm", "SUPERSTRUCTURE") == "walls"
    assert classify_element("Item as per drawing", "DOORS AND WINDOWS") == "doors_windows"
    assert classify_element("Electrical wiring") == "services"
    assert classify_element("Something unusual") == "other"
