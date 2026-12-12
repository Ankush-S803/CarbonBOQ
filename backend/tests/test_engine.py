"""Calculation engine. Expected numbers are worked by hand in the comments."""

import pytest
from sqlalchemy.orm import Session

from app.engine import Assumptions, EngineItem, calculate_item, calculate_project
from app.reference import Reference, load_reference

ROAD = 0.107  # kgCO2e per t.km (activity_factors.csv, ROAD_HGV)
M25 = 333.39  # kgCO2e per m3 (derived: 350 x 0.912 + 1900 x 0.00747)


@pytest.fixture
def ref(session: Session) -> Reference:
    return load_reference(session)


def _item(id: int, qty: float, unit: str, code: str | None, element: str = "structure",
          thickness: float | None = None, confidence: float = 0.95) -> EngineItem:  # fmt: skip
    return EngineItem(id, f"item {id}", element, qty, unit, code, thickness, confidence)


def test_120_m3_of_m25_by_hand(ref: Reference) -> None:
    r = calculate_item(_item(1, 120, "m3", "CONC_M25"), ref.materials, ref.defaults,
                       ref.activity, Assumptions())  # fmt: skip
    # A1-A3: 120 m3 x 333.39 kgCO2e/m3 = 40,006.8 kgCO2e
    assert r.a1a3 == pytest.approx(40_006.8, abs=0.01)
    # A4: 120 m3 x 2400 kg/m3 = 288 t ; 288 t x 30 km x 0.107 = 924.48 kgCO2e
    assert r.mass_kg == pytest.approx(288_000)
    assert r.a4 == pytest.approx(924.48, abs=0.01)
    # A5 waste: WR 5% -> WF = 0.05/0.95 = 0.0526316 ; x (40,006.8 + 924.48) = 2,154.28
    assert r.a5w == pytest.approx(2_154.28, abs=0.01)
    assert r.total == pytest.approx(43_085.56, abs=0.02)
    assert r.status == "ok"
    assert r.factor_status == "needs_verification"


def test_rebar_in_tonnes_by_hand(ref: Reference) -> None:
    r = calculate_item(_item(2, 9.8, "t", "REBAR_BF"), ref.materials, ref.defaults,
                       ref.activity, Assumptions())  # fmt: skip
    # A1-A3: 9,800 kg x 1.99 = 19,502 ; A4: 9.8 t x 400 km x 0.107 = 419.44
    assert r.a1a3 == pytest.approx(19_502.0)
    assert r.a4 == pytest.approx(419.44)
    # A5w: 0.05/0.95 x 19,921.44 = 1,048.50
    assert r.a5w == pytest.approx(1_048.50, abs=0.01)


def test_half_brick_wall_in_m2_by_hand(ref: Reference) -> None:
    r = calculate_item(_item(3, 86, "m2", "CLAY_BRICK", "walls", thickness=0.115),
                       ref.materials, ref.defaults, ref.activity, Assumptions())  # fmt: skip
    # 86 m2 x 0.115 m = 9.89 m3 ; x 500 bricks x 3.0 kg = 14,835 kg ; x 0.213 = 3,159.86
    assert r.declared_quantity == pytest.approx(14_835)
    assert r.a1a3 == pytest.approx(3_159.855)
    # A4: 14.835 t x 50 km x 0.107 = 79.37 ; A5w: 0.10/0.90 x 3,239.22 = 359.91
    assert r.a4 == pytest.approx(79.367, abs=0.001)
    assert r.a5w == pytest.approx(359.914, abs=0.001)


def test_out_of_scope_unmatched_and_unconvertible(ref: Reference) -> None:
    a = Assumptions()
    oos = calculate_item(_item(1, 420, "m3", "OUT_OF_SCOPE"), ref.materials, ref.defaults,
                         ref.activity, a)  # fmt: skip
    assert (oos.status, oos.total) == ("out_of_scope", 0)
    un = calculate_item(_item(2, 1, "ls", None), ref.materials, ref.defaults, ref.activity, a)
    assert un.status == "unmatched"
    err = calculate_item(_item(3, 10, "m2", "AAC_BLOCK"), ref.materials, ref.defaults,
                         ref.activity, a)  # fmt: skip
    assert err.status == "error"
    assert "thickness" in err.message


def test_project_totals_add_up(ref: Reference) -> None:
    items = [
        _item(1, 120, "m3", "CONC_M25", "foundation"),
        _item(2, 9.8, "t", "REBAR_BF", "foundation"),
        _item(3, 86, "m2", "CLAY_BRICK", "walls", thickness=0.115, confidence=0.4),
        _item(4, 420, "m3", "OUT_OF_SCOPE", "foundation"),
        _item(5, 1, "ls", None, "services", confidence=0.0),
    ]
    res = calculate_project(items, ref.materials, ref.defaults, ref.activity)
    a1a3 = 40_006.8 + 19_502.0 + 3_159.855
    assert res.stages.a1a3 == pytest.approx(a1a3)
    # Default site energy: 2% of A1-A3
    assert res.stages.a5s == pytest.approx(0.02 * a1a3)
    assert res.total_kgco2e == pytest.approx(
        res.stages.a1a3 + res.stages.a4 + res.stages.a5w + res.stages.a5s
    )
    # Breakdowns reconcile with the total.
    assert sum(g.total for g in res.by_element) == pytest.approx(res.total_kgco2e)
    assert sum(g.total for g in res.by_material) == pytest.approx(res.total_kgco2e)
    assert sum(g.total for g in res.stage_rows) == pytest.approx(res.total_kgco2e)
    assert sum(g.share for g in res.by_element) == pytest.approx(1.0)
    assert res.by_element[0].key == "foundation"
    cov = res.coverage
    assert (cov.items, cov.calculated, cov.out_of_scope, cov.unmatched) == (5, 3, 1, 1)
    assert cov.low_confidence == 1  # the brick wall at 0.4; unmatched lines are counted apart
    assert 0 < cov.flagged_factor_share < 1  # concrete is flagged, rebar and brick are cited


def test_metered_site_energy_by_hand(ref: Reference) -> None:
    a = Assumptions(site_energy_method="metered", site_electricity_kwh=10_000,
                    site_diesel_litres=2_000)  # fmt: skip
    res = calculate_project([_item(1, 1, "m3", "CONC_M25")], ref.materials, ref.defaults,
                            ref.activity, a)  # fmt: skip
    # 10,000 kWh x 0.716 + 2,000 l x 2.66 = 7,160 + 5,320 = 12,480
    assert res.stages.a5s == pytest.approx(12_480)
    assert "metered" in res.site_energy_note
    assert res.intensity_kgco2e_m2 is None


def test_intensity_per_m2(ref: Reference) -> None:
    a = Assumptions(built_up_area_m2=100)
    res = calculate_project([_item(1, 1, "m3", "CONC_M25")], ref.materials, ref.defaults,
                            ref.activity, a)  # fmt: skip
    assert res.intensity_kgco2e_m2 == pytest.approx(res.total_kgco2e / 100)


def test_assumption_overrides(ref: Reference) -> None:
    a = Assumptions(a4_distance_overrides={"concrete": 10}, a5_waste_overrides={"concrete": 0})
    r = calculate_item(_item(1, 120, "m3", "CONC_M25"), ref.materials, ref.defaults,
                       ref.activity, a)  # fmt: skip
    # 288 t x 10 km x 0.107 = 308.16 ; no waste
    assert r.a4 == pytest.approx(308.16)
    assert r.a5w == 0


def test_empty_project(ref: Reference) -> None:
    res = calculate_project([], ref.materials, ref.defaults, ref.activity)
    assert res.total_kgco2e == 0
    assert res.coverage.flagged_factor_share == 0
