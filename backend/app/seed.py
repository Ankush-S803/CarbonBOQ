"""Reference-data loader.

Every number comes from app/data/*.csv, which name a source and a verification status
for each row. Concrete and mortar factors are not typed in: they are derived here from an
assumed mix design (mix_designs.csv) multiplied by ICE v3.0 constituent factors
(constituents.csv), so the arithmetic is reproducible and the assumptions are visible.
"""

import csv
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.models import ActivityFactor, CategoryDefault, CostRate, EmissionFactor, SwapOption

DATA_DIR = Path(__file__).resolve().parent / "data"


def _read(name: str) -> list[dict[str, str]]:
    with (DATA_DIR / name).open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _num(value: str | None) -> float | None:
    if value is None or value.strip() == "":
        return None
    return float(value)


def _int(value: str | None) -> int | None:
    n = _num(value)
    return int(n) if n is not None else None


def load_constituents() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for row in _read("constituents.csv"):
        out[row["code"]] = {**row, "kgco2e_per_kg": float(row["kgco2e_per_kg"])}
    return out


def derive_mix_rows() -> list[dict[str, Any]]:
    """Concrete/mortar factor per m3 = sum(constituent kg x constituent kgCO2e/kg)."""
    cons = load_constituents()
    rows: list[dict[str, Any]] = []
    for mix in _read("mix_designs.csv"):
        parts = {
            "CEM_I": float(mix["cement_kg"]),
            "GGBS": float(mix["ggbs_kg"]),
            "PFA": float(mix["pfa_kg"]),
            "AGG": float(mix["aggregate_kg"]),
        }
        factor = sum(kg * cons[c]["kgco2e_per_kg"] for c, kg in parts.items())
        used = [c for c, kg in parts.items() if kg > 0]
        terms = " + ".join(f"{parts[c]:g} kg {c} x {cons[c]['kgco2e_per_kg']:g}" for c in used)
        # A derived row is only as verified as its least-verified input; the mix itself
        # is an assumption, so every derived row needs verification.
        rows.append(
            {
                "code": mix["code"],
                "material": mix["material"],
                "category": mix["category"],
                "declared_unit": "m3",
                "kgco2e_per_unit": round(factor, 2),
                "density_kg_m3": _num(mix["density_kg_m3"]),
                "default_thickness_m": _num(mix["default_thickness_m"]),
                "kg_per_m2": None,
                "kg_per_unit": None,
                "units_per_m3": None,
                "source": "Derived: assumed mix design x ICE v3.0 constituents",
                "source_detail": f"Per m3: {terms}",
                "year": 2019,
                "region": "India (assumed mix)",
                "status": "needs_verification",
                "aliases": mix["aliases"],
                "notes": mix["notes"],
                "derivation": terms,
            }
        )
    return rows


def emission_factor_rows() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for r in _read("materials.csv"):
        rows.append(
            {
                "code": r["code"],
                "material": r["material"],
                "category": r["category"],
                "declared_unit": r["declared_unit"],
                "kgco2e_per_unit": float(r["kgco2e_per_unit"]),
                "density_kg_m3": _num(r["density_kg_m3"]),
                "default_thickness_m": _num(r["default_thickness_m"]),
                "kg_per_m2": _num(r["kg_per_m2"]),
                "kg_per_unit": _num(r["kg_per_unit"]),
                "units_per_m3": _num(r["units_per_m3"]),
                "source": r["source"],
                "source_detail": r["source_detail"],
                "year": _int(r["year"]),
                "region": r["region"],
                "status": r["status"],
                "aliases": r["aliases"],
                "notes": r["notes"],
                "derivation": "",
            }
        )
    return rows + derive_mix_rows()


def seed_reference_data(session: Session) -> dict[str, int]:
    """Upsert all reference tables from the CSVs. Safe to run repeatedly."""
    counts: dict[str, int] = {}
    factors = emission_factor_rows()
    for row in factors:
        session.merge(EmissionFactor(**row))
    counts["emission_factors"] = len(factors)
    session.flush()

    acts = _read("activity_factors.csv")
    for r in acts:
        session.merge(
            ActivityFactor(
                code=r["code"],
                description=r["description"],
                unit=r["unit"],
                kgco2e_per_unit=float(r["kgco2e_per_unit"]),
                source=r["source"],
                source_detail=r["source_detail"],
                year=_int(r["year"]),
                region=r["region"],
                status=r["status"],
                notes=r["notes"],
            )
        )
    counts["activity_factors"] = len(acts)

    cats = _read("category_defaults.csv")
    for r in cats:
        session.merge(
            CategoryDefault(
                category=r["category"],
                a4_distance_km=float(r["a4_distance_km"]),
                a4_mode=r["a4_mode"],
                a5_waste_rate=float(r["a5_waste_rate"]),
                source=r["source"],
                status=r["status"],
                notes=r["notes"],
            )
        )
    counts["category_defaults"] = len(cats)

    costs = _read("cost_rates.csv")
    for r in costs:
        session.merge(
            CostRate(
                material_code=r["material_code"],
                unit=r["unit"],
                rate_inr=float(r["rate_inr"]),
                basis=r["basis"],
                source=r["source"],
                year=_int(r["year"]),
                region=r["region"],
                status=r["status"],
            )
        )
    counts["cost_rates"] = len(costs)

    swaps = _read("swap_options.csv")
    for r in swaps:
        session.merge(SwapOption(**r))
    counts["swap_options"] = len(swaps)
    session.commit()
    return counts


def main() -> None:
    from app.db import get_sessionmaker

    with get_sessionmaker()() as session:
        counts = seed_reference_data(session)
    for table, n in counts.items():
        print(f"seeded {n:>3} rows into {table}")


if __name__ == "__main__":
    main()
