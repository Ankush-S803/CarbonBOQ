"""BOQ unit normalisation. Indian BOQs mix SI and imperial units and many spellings."""

import re

# Canonical units used throughout the engine.
CANONICAL = ("m3", "m2", "m", "kg", "t", "nos", "bag", "l", "kWh", "ls")

_ALIASES: dict[str, str] = {
    # volume
    "m3": "m3", "cum": "m3", "cu.m": "m3", "cu m": "m3", "cubic metre": "m3", "cubic meter": "m3",
    "cbm": "m3", "cu.mt": "m3", "cumt": "m3", "m³": "m3", "cmt": "m3",
    # area
    "m2": "m2", "sqm": "m2", "sq.m": "m2", "sq m": "m2", "sq.mt": "m2", "sqmt": "m2",
    "square metre": "m2", "square meter": "m2", "m²": "m2", "smt": "m2",
    # length
    "m": "m", "rm": "m", "rmt": "m", "r.m": "m", "mtr": "m", "metre": "m", "meter": "m",
    "running metre": "m", "running meter": "m", "lm": "m", "rmtr": "m",
    # mass ("MT" in Indian BOQs is metric tonne, never metre)
    "kg": "kg", "kgs": "kg", "kilogram": "kg", "kilograms": "kg",
    "t": "t", "mt": "t", "tonne": "t", "tonnes": "t", "ton": "t", "tons": "t", "m.t": "t",
    # count
    "nos": "nos", "no": "nos", "number": "nos", "numbers": "nos", "each": "nos", "nr": "nos",
    "pcs": "nos", "pc": "nos", "unit": "nos", "units": "nos",
    "bag": "bag", "bags": "bag",
    # other
    "l": "l", "ltr": "l", "litre": "l", "litres": "l", "liter": "l", "liters": "l",
    "kwh": "kWh", "ls": "ls", "lump sum": "ls", "lumpsum": "ls", "job": "ls", "lot": "ls",
}  # fmt: skip

# Imperial and other units converted at parse time: alias -> (canonical, multiplier)
_CONVERTED: dict[str, tuple[str, float]] = {
    "cft": ("m3", 0.0283168), "cu.ft": ("m3", 0.0283168), "cuft": ("m3", 0.0283168),
    "sft": ("m2", 0.092903), "sqft": ("m2", 0.092903), "sq.ft": ("m2", 0.092903),
    "sq ft": ("m2", 0.092903), "rft": ("m", 0.3048), "r.ft": ("m", 0.3048),
    "qtl": ("kg", 100.0), "quintal": ("kg", 100.0), "quintals": ("kg", 100.0),
}  # fmt: skip


def _clean(raw: str) -> str:
    s = raw.strip().lower().replace(" ", " ")
    s = re.sub(r"\s+", " ", s)
    s = s.rstrip(".").strip()
    return s


def normalise_unit(raw: str | None) -> tuple[str | None, float]:
    """Return (canonical unit, quantity multiplier). Unknown units give (None, 1.0)."""
    if raw is None:
        return None, 1.0
    s = _clean(str(raw))
    if not s:
        return None, 1.0
    for candidate in (s, s.replace(" ", ""), s.replace(".", ""), s.replace("-", " ")):
        if candidate in _ALIASES:
            return _ALIASES[candidate], 1.0
        if candidate in _CONVERTED:
            return _CONVERTED[candidate]
    return None, 1.0


def is_unit_token(raw: str | None) -> bool:
    return normalise_unit(raw)[0] is not None
