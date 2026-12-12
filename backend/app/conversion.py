"""Convert a BOQ quantity between units using a material's physical data.

Every conversion path is explicit; if one is missing the conversion fails rather than
guessing. m2 -> m3 uses the thickness written in the BOQ line when there is one, otherwise
the material's default thickness.
"""

from app.materials import Material


class ConversionError(ValueError):
    pass


def to_kg(qty: float, unit: str, m: Material, thickness_m: float | None = None) -> float:
    """Mass in kg of `qty` `unit` of material `m`."""
    if unit == "kg":
        return qty
    if unit == "t":
        return qty * 1000.0
    if unit in ("nos", "bag"):
        if m.kg_per_unit:
            return qty * m.kg_per_unit
        if m.units_per_m3 and m.density_kg_m3:
            return qty / m.units_per_m3 * m.density_kg_m3
        raise ConversionError(f"no mass per unit for {m.code}")
    if unit == "m3":
        if m.density_kg_m3:
            return qty * m.density_kg_m3
        if m.units_per_m3 and m.kg_per_unit:
            return qty * m.units_per_m3 * m.kg_per_unit
        raise ConversionError(f"no density for {m.code}")
    if unit == "m2":
        # A kg/m2 figure (paint coverage, window frame mass) is per m2 of the element and
        # wins over any thickness, which may describe another component (e.g. the glass).
        if m.kg_per_m2:
            return qty * m.kg_per_m2
        return to_kg(to_m3(qty, unit, m, thickness_m), "m3", m)
    raise ConversionError(f"unit '{unit}' cannot be converted to mass for {m.code}")


def to_m3(qty: float, unit: str, m: Material, thickness_m: float | None = None) -> float:
    """Volume in m3 (for masonry: volume of wall built)."""
    if unit == "m3":
        return qty
    if unit == "m2":
        t = thickness_m or m.default_thickness_m
        if not t:
            raise ConversionError(f"no thickness for {m.code}; add 'NN mm thick' to the line")
        return qty * t
    if unit in ("nos", "bag") and m.units_per_m3:
        return qty / m.units_per_m3
    kg = to_kg(qty, unit, m, thickness_m)
    if m.units_per_m3 and m.kg_per_unit:
        return kg / m.kg_per_unit / m.units_per_m3
    if m.density_kg_m3:
        return kg / m.density_kg_m3
    raise ConversionError(f"no density for {m.code}")


def to_m2(qty: float, unit: str, m: Material, thickness_m: float | None = None) -> float:
    if unit == "m2":
        return qty
    t = thickness_m or m.default_thickness_m
    if t:
        return to_m3(qty, unit, m, thickness_m) / t
    if m.kg_per_m2:
        return to_kg(qty, unit, m, thickness_m) / m.kg_per_m2
    raise ConversionError(f"no thickness or kg/m2 for {m.code}")


def convert(
    qty: float, unit: str, target: str, m: Material, thickness_m: float | None = None
) -> float:
    """Convert to the target unit (kg, t, m3, m2, nos, bag)."""
    if unit == target:
        return qty
    if target == "kg":
        return to_kg(qty, unit, m, thickness_m)
    if target == "t":
        return to_kg(qty, unit, m, thickness_m) / 1000.0
    if target == "m3":
        return to_m3(qty, unit, m, thickness_m)
    if target == "m2":
        return to_m2(qty, unit, m, thickness_m)
    if target in ("nos", "bag"):
        if unit in ("nos", "bag"):
            return qty
        if m.units_per_m3 and unit in ("m3", "m2"):
            return to_m3(qty, unit, m, thickness_m) * m.units_per_m3
        if m.kg_per_unit:
            return to_kg(qty, unit, m, thickness_m) / m.kg_per_unit
        raise ConversionError(f"no mass per unit for {m.code}")
    raise ConversionError(f"cannot convert {unit} to {target}")


def can_convert(unit: str, m: Material, thickness_m: float | None = None) -> bool:
    if m.is_out_of_scope:
        return True
    try:
        convert(1.0, unit, m.declared_unit, m, thickness_m)
    except ConversionError:
        return False
    return True
