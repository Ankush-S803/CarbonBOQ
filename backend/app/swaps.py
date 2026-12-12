"""Material substitution ("swaps"): replace one material with a lower-carbon one.

A swap keeps the *function* of the line constant, not its mass: a wall stays the same
volume (basis "volume"), a quantity of rebar stays the same mass ("mass"), a floor stays
the same area ("area").
"""

from dataclasses import dataclass, replace

from app.conversion import convert, to_kg, to_m2, to_m3
from app.engine import EngineItem
from app.materials import Material


@dataclass(frozen=True)
class Swap:
    code: str
    from_code: str
    to_code: str
    basis: str
    title: str
    caveat: str


def substitute(item: EngineItem, swap: Swap, materials: dict[str, Material]) -> EngineItem:
    """The same line, built with swap.to_code instead. Raises ConversionError if impossible."""
    src = materials[swap.from_code]
    if swap.basis == "volume":
        qty, unit = to_m3(item.quantity, item.unit, src, item.thickness_m), "m3"
    elif swap.basis == "mass":
        qty, unit = to_kg(item.quantity, item.unit, src, item.thickness_m), "kg"
    elif swap.basis == "area":
        qty, unit = to_m2(item.quantity, item.unit, src, item.thickness_m), "m2"
    else:
        raise ValueError(f"unknown swap basis {swap.basis}")
    return replace(item, quantity=qty, unit=unit, material_code=swap.to_code, thickness_m=None)


# ---------------------------------------------------------------- evaluation


@dataclass(frozen=True)
class CostRateValue:
    material_code: str
    unit: str
    rate_inr: float
    status: str


def line_cost(item: EngineItem, m: Material, rate: CostRateValue) -> float:
    """Supply cost of a line in Rs, converting the BOQ quantity into the rate's unit."""
    return convert(item.quantity, item.unit, rate.unit, m, item.thickness_m) * rate.rate_inr
