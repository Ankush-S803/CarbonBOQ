"""BOQ parsing: .xlsx, .csv and text-based .pdf into line items.

Real BOQs have title blocks above the header row, section headings, descriptions that run
over several rows, subtotal rows, quantities written as text ("1,250.50") and units in a
dozen spellings. The parser handles these and reports anything it skipped as a warning
instead of failing silently.
"""

import csv
import io
import re
from dataclasses import dataclass, field

from app.elements import classify_element
from app.units import is_unit_token, normalise_unit


class ParseError(ValueError):
    """The file could not be read as a BOQ. The message is shown to the user."""


@dataclass
class ParsedItem:
    row_ref: str
    description: str
    quantity: float
    unit: str
    section: str = ""
    element: str = "other"
    thickness_m: float | None = None


@dataclass
class ParseResult:
    items: list[ParsedItem]
    warnings: list[str] = field(default_factory=list)
    source: str = ""  # e.g. sheet name or "pdf table"


_HEADER_WORDS = {
    "description": re.compile(
        r"^(item )?(description|particulars|details|specification|item of work|"
        r"description of (item|work)s?|work description|name of work)\b", re.I
    ),
    "quantity": re.compile(r"^(qty|qnty|quantity|quantities|qty\.|total qty|est\.? qty)\b", re.I),
    "unit": re.compile(r"^(unit|units|uom|u\.o\.m)\b", re.I),
    "ref": re.compile(r"^(s\.? ?no|sl\.? ?no|sr\.? ?no|item( no)?|no\.?|ref|code|#)\.?$", re.I),
}  # fmt: skip

_SKIP_ROW = re.compile(
    r"^\s*(sub[- ]?total|total|grand total|carried (over|forward)|brought forward|c/f|b/f|"
    r"amount in words|note[s]?\s*:|rate only)\b",
    re.I,
)
_NUM = re.compile(r"^[+-]?\d{1,3}(,\d{2,3})*(\.\d+)?$|^[+-]?\d+(\.\d+)?$")
_NUM_WITH_UNIT = re.compile(r"^([+-]?[\d,]*\.?\d+)\s*([a-zA-Z][a-zA-Z .²³]*)$")


def parse_number(value: object) -> float | None:
    """Parse '1,250.50', '1,25,000', '  12 ', 12.0. Returns None for blanks and dashes."""
    if value is None:
        return None
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return float(value)
    s = str(value).strip().replace(" ", "").replace(" ", "")
    if not s or s in {"-", "--", "—", "nil", "NIL"}:
        return None
    if _NUM.match(s):
        return float(s.replace(",", ""))
    return None


_THICK_PATTERNS = [
    re.compile(r"(\d+(?:\.\d+)?)\s*mm\s*(?:thick|thk|th\.)", re.I),
    re.compile(r"(?:thick(?:ness)?|thk)\.?\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*mm", re.I),
    re.compile(r"(\d+(?:\.\d+)?)\s*mm\s+(?:brick|block|aac|wall|masonry|plaster|screed|pcc|"
               r"paver|tile|coat|slab|membrane)", re.I),
    re.compile(r"(?:flooring|floor|cladding|plaster|board|sheet|screed|slab|stone|granite|marble)"
               r"\s+(\d+(?:\.\d+)?)\s*mm\b", re.I),
]  # fmt: skip


def extract_thickness_m(description: str) -> float | None:
    """'12 mm thick plaster' -> 0.012. 'Half brick' -> 0.115. Only used for m2 items."""
    for pat in _THICK_PATTERNS:
        m = pat.search(description)
        if m:
            mm = float(m.group(1))
            if 1 <= mm <= 1000:
                return round(mm / 1000, 4)
    d = description.lower()
    if re.search(r"half[- ]brick", d):
        return 0.115
    if re.search(r"one[- ]brick|full[- ]brick", d):
        return 0.23
    return None


def _cell(v: object) -> str:
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


# ---------------------------------------------------------------- readers


def _rows_from_csv(data: bytes) -> list[list[str]]:
    text = None
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ParseError("Could not decode the CSV file. Save it as UTF-8 and try again.")
    sample = text[:4096]
    try:
        dialect: type[csv.Dialect] | csv.Dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    return [[c.strip() for c in row] for row in csv.reader(io.StringIO(text), dialect)]


def _sheets_from_xlsx(data: bytes) -> list[tuple[str, list[list[str]]]]:
    from openpyxl import load_workbook

    try:
        wb = load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    except Exception as exc:  # openpyxl raises many types for corrupt files
        raise ParseError(f"Could not open the Excel file ({exc.__class__.__name__}).") from exc
    sheets = []
    for ws in wb.worksheets:
        rows = [[_cell(v) for v in row] for row in ws.iter_rows(values_only=True)]
        sheets.append((ws.title, rows))
    wb.close()
    return sheets


def _rows_from_pdf(data: bytes) -> tuple[list[list[str]], str]:
    import pdfplumber

    try:
        pdf = pdfplumber.open(io.BytesIO(data))
    except Exception as exc:
        raise ParseError(f"Could not open the PDF ({exc.__class__.__name__}).") from exc
    table_rows: list[list[str]] = []
    text_lines: list[str] = []
    with pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for row in table:
                    table_rows.append([_cell(c).replace("\n", " ") for c in row])
            text_lines.extend((page.extract_text() or "").splitlines())
    if table_rows and _find_header(table_rows) is not None:
        return table_rows, "pdf table"
    if not any(line.strip() for line in text_lines):
        raise ParseError(
            "The PDF has no extractable text. It is probably scanned; export the BOQ to Excel "
            "or CSV, or run OCR first."
        )
    return _rows_from_text_lines(text_lines), "pdf text"


_TEXT_LINE = re.compile(
    r"^\s*(?P<ref>[\d.]+[a-z]?\)?|[a-z]\))?\s*(?P<desc>.+?)\s+"
    r"(?P<qty>[\d,]*\.?\d+)\s+(?P<unit>[A-Za-z][A-Za-z.²³ ]{0,12}?)"
    r"(?:\s+[\d,]*\.?\d+){0,2}\s*$"
)
_TEXT_LINE_UNIT_FIRST = re.compile(
    r"^\s*(?P<ref>[\d.]+[a-z]?\)?)?\s*(?P<desc>.+?)\s+(?P<unit>[A-Za-z][A-Za-z.²³]{0,8})\s+"
    r"(?P<qty>[\d,]*\.?\d+)(?:\s+[\d,]*\.?\d+){0,2}\s*$"
)


def _rows_from_text_lines(lines: list[str]) -> list[list[str]]:
    """Turn free text lines into [ref, description, quantity, unit] rows."""
    rows: list[list[str]] = [["Item", "Description", "Quantity", "Unit"]]
    for line in lines:
        if not line.strip():
            continue
        m = _TEXT_LINE_UNIT_FIRST.match(line)
        if not (m and is_unit_token(m.group("unit"))):
            m = _TEXT_LINE.match(line)
        if m and is_unit_token(m.group("unit")) and parse_number(m.group("qty")) is not None:
            rows.append([m.group("ref") or "", m.group("desc"), m.group("qty"), m.group("unit")])
        else:
            rows.append(["", line.strip(), "", ""])
    return rows


# ---------------------------------------------------------------- structure


@dataclass
class _Columns:
    header_row: int
    description: int
    quantity: int
    unit: int | None
    ref: int | None


def _find_header(rows: list[list[str]]) -> _Columns | None:
    for i, row in enumerate(rows[:40]):
        found: dict[str, int] = {}
        for j, cell in enumerate(row):
            c = cell.strip()
            if not c:
                continue
            for key, pat in _HEADER_WORDS.items():
                if key not in found and pat.search(c):
                    found[key] = j
                    break
        if "description" in found and "quantity" in found:
            return _Columns(i, found["description"], found["quantity"], found.get("unit"),
                            found.get("ref"))  # fmt: skip
    return None


def _guess_columns(rows: list[list[str]]) -> _Columns | None:
    """No header row: pick the widest text column, a numeric column and a unit column."""
    width = max((len(r) for r in rows), default=0)
    if width < 2:
        return None
    text_len = [0] * width
    numeric = [0] * width
    unitish = [0] * width
    for row in rows:
        for j, c in enumerate(row):
            if parse_number(c) is not None:
                numeric[j] += 1
            elif is_unit_token(c):
                unitish[j] += 1
            else:
                text_len[j] += len(c)
    desc = max(range(width), key=lambda j: text_len[j])
    unit = max(range(width), key=lambda j: unitish[j])
    unit_col = unit if unitish[unit] > 0 else None
    # Quantity: the numeric column nearest after the unit/description columns.
    candidates = [j for j in range(width) if numeric[j] > 0 and j != desc]
    if not candidates:
        return None
    anchor = unit_col if unit_col is not None else desc
    qty = min(candidates, key=lambda j: (j < anchor, abs(j - anchor)))
    return _Columns(-1, desc, qty, unit_col, None)


def _looks_like_section(text: str) -> bool:
    t = text.strip()
    if not t or len(t) > 70:
        return False
    letters = [c for c in t if c.isalpha()]
    upper = bool(letters) and sum(c.isupper() for c in letters) / len(letters) > 0.8
    return (
        upper
        or t.endswith(":")
        or bool(re.match(r"^(part|section|bill|schedule)\s*[-:]?\s*[\w\d]+", t, re.I))
    )


def rows_to_items(rows: list[list[str]], label: str) -> ParseResult:
    cols = _find_header(rows)
    warnings: list[str] = []
    if cols is None:
        cols = _guess_columns(rows)
        if cols is None:
            raise ParseError(
                "Could not find description and quantity columns. Add a header row with "
                "'Description', 'Quantity' and 'Unit'."
            )
        warnings.append("No header row found; columns were guessed from the data.")
    items: list[ParsedItem] = []
    section = ""
    last_item_row = -10
    # An item number with text but no quantity starts a description that the next row(s)
    # finish ("R.C.C. work M-25 in footing," / "beam and slab ... 64.00 Cu.M.").
    pending: tuple[str, str] | None = None
    for i in range(cols.header_row + 1, len(rows)):
        row = rows[i] + [""] * 8

        def get(j: int | None, row: list[str] = row) -> str:
            return row[j].strip() if j is not None and j < len(row) else ""

        desc = re.sub(r"\s+", " ", get(cols.description))
        qty_raw = get(cols.quantity)
        unit_raw = get(cols.unit)
        ref = get(cols.ref)
        row_label = f"{label} row {i + 1}"
        if not desc and not qty_raw:
            continue
        if _SKIP_ROW.match(desc) or _SKIP_ROW.match(ref):
            continue
        qty = parse_number(qty_raw)
        if qty is None and qty_raw:
            m = _NUM_WITH_UNIT.match(qty_raw)  # "120 cum" in the quantity cell
            if m:
                qty = parse_number(m.group(1))
                unit_raw = unit_raw or m.group(2)
        if qty is None:
            if not desc:
                continue
            if _looks_like_section(desc):
                section = desc.rstrip(":").strip()
                pending = None
            elif ref and not qty_raw:
                pending = (ref, desc)
            elif pending is not None and not ref and not qty_raw:
                pending = (pending[0], f"{pending[1]} {desc}")
            elif items and i == last_item_row + 1 and not unit_raw and not ref:
                # Wrapped description continues on the next row.
                items[-1].description = f"{items[-1].description} {desc}"
                last_item_row = i
            elif qty_raw:
                warnings.append(f"{row_label}: quantity '{qty_raw}' is not a number; skipped.")
            continue
        if pending is not None and not ref:
            ref, desc = pending[0], f"{pending[1]} {desc}".strip()
        pending = None
        if not desc:
            warnings.append(f"{row_label}: quantity {qty_raw} has no description; skipped.")
            continue
        if qty <= 0:
            warnings.append(f"{row_label}: zero or negative quantity; skipped.")
            continue
        unit, mult = normalise_unit(unit_raw)
        if unit is None:
            warnings.append(
                f"{row_label}: unit '{unit_raw or '(blank)'}' not recognised; item kept with "
                "unit 'unknown' and excluded from totals until fixed."
            )
            unit = "unknown"
        elif mult != 1.0:
            warnings.append(
                f"{row_label}: {qty:g} {unit_raw} converted to {qty * mult:.2f} {unit}."
            )
            qty = qty * mult
        items.append(
            ParsedItem(
                row_ref=ref or str(i + 1),
                description=desc,
                quantity=round(qty, 4),
                unit=unit,
                section=section,
            )
        )
        last_item_row = i
    for item in items:
        item.element = classify_element(item.description, item.section)
        item.thickness_m = extract_thickness_m(item.description)
    return ParseResult(items=items, warnings=warnings, source=label)


SUPPORTED = (".xlsx", ".xlsm", ".csv", ".pdf")


def parse_boq(filename: str, data: bytes) -> ParseResult:
    name = filename.lower()
    if not data:
        raise ParseError("The file is empty.")
    if name.endswith(".csv"):
        result = rows_to_items(_rows_from_csv(data), "CSV")
    elif name.endswith((".xlsx", ".xlsm")):
        best: ParseResult | None = None
        errors = []
        for title, rows in _sheets_from_xlsx(data):
            try:
                res = rows_to_items(rows, f"Sheet '{title}'")
            except ParseError as exc:
                errors.append(str(exc))
                continue
            if best is None or len(res.items) > len(best.items):
                best = res
        if best is None:
            raise ParseError(errors[0] if errors else "The workbook has no sheets.")
        result = best
    elif name.endswith(".pdf"):
        rows, label = _rows_from_pdf(data)
        result = rows_to_items(rows, label)
    elif name.endswith(".xls"):
        raise ParseError("Old .xls files are not supported. Save as .xlsx and upload again.")
    else:
        raise ParseError(f"Unsupported file type. Upload one of: {', '.join(SUPPORTED)}.")
    if not result.items:
        raise ParseError(
            "No line items with a quantity were found. Check that the file has description, "
            "quantity and unit columns."
        )
    return result
