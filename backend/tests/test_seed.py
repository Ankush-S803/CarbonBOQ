import csv

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ActivityFactor, CategoryDefault, CostRate, EmissionFactor, SwapOption
from app.seed import DATA_DIR, derive_mix_rows, emission_factor_rows, seed_reference_data


def test_every_factor_row_names_a_source_and_status(session: Session) -> None:
    rows = session.scalars(select(EmissionFactor)).all()
    assert len(rows) >= 35
    for r in rows:
        assert r.source.strip(), r.code
        assert r.status in {"cited", "needs_verification", "n/a"}, r.code
        assert r.declared_unit in {"kg", "m3", "m2", "nos"}, r.code
        assert r.kgco2e_per_unit >= 0


def test_m25_concrete_is_derived_from_mix_design_by_hand() -> None:
    # Hand check: 350 kg CEM I x 0.912 = 319.20 ; 1900 kg aggregate x 0.00747 = 14.193
    # total = 333.393 -> 333.39 kgCO2e/m3
    rows = {r["code"]: r for r in derive_mix_rows()}
    assert rows["CONC_M25"]["kgco2e_per_unit"] == pytest.approx(333.39, abs=0.01)
    # 50% GGBS: 175 x 0.912 + 175 x 0.083 + 1900 x 0.00747 = 159.6 + 14.525 + 14.193 = 188.318
    assert rows["CONC_M25_GGBS50"]["kgco2e_per_unit"] == pytest.approx(188.32, abs=0.01)
    assert rows["CONC_M25"]["status"] == "needs_verification"


def test_blended_concretes_keep_total_binder_constant() -> None:
    mixes = {r["code"]: r for r in csv.DictReader((DATA_DIR / "mix_designs.csv").open())}

    def binder(code: str) -> float:
        m = mixes[code]
        return float(m["cement_kg"]) + float(m["ggbs_kg"]) + float(m["pfa_kg"])

    for code in mixes:
        if "_FA30" in code or "_GGBS50" in code:
            base = code.split("_FA30")[0].split("_GGBS50")[0]
            assert binder(code) == pytest.approx(binder(base)), code


def test_reference_tables_are_seeded_and_linked(session: Session) -> None:
    codes = {r.code for r in session.scalars(select(EmissionFactor))}
    cats = {c.category for c in session.scalars(select(CategoryDefault))}
    for r in session.scalars(select(EmissionFactor)):
        assert r.category in cats, f"{r.code} has no A4/A5 defaults"
    for cost in session.scalars(select(CostRate)):
        assert cost.material_code in codes
        assert cost.status == "needs_verification"  # no published schedule is bundled
    for swap in session.scalars(select(SwapOption)):
        assert swap.from_code in codes and swap.to_code in codes
        assert swap.basis in {"volume", "mass", "area"}
    acts = {a.code for a in session.scalars(select(ActivityFactor))}
    assert {"ROAD_HGV", "RAIL_FREIGHT", "GRID_INDIA", "DIESEL"} <= acts


def test_seeding_is_idempotent(session: Session) -> None:
    before = len(session.scalars(select(EmissionFactor)).all())
    seed_reference_data(session)
    assert (
        len(session.scalars(select(EmissionFactor)).all()) == before == len(emission_factor_rows())
    )


def test_every_swap_has_costs_for_both_sides(session: Session) -> None:
    costed = {c.material_code for c in session.scalars(select(CostRate))}
    for swap in session.scalars(select(SwapOption)):
        assert swap.from_code in costed and swap.to_code in costed, swap.code
