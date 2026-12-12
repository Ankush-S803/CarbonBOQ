"""Swap engine. Expected numbers are worked by hand in the comments."""

import pytest
from sqlalchemy.orm import Session

from app.engine import Assumptions, EngineItem
from app.reference import load_reference
from app.services import load_costs, load_swaps
from app.swap_engine import SwapContext, evaluate_swaps, scenario
from app.swaps import substitute


@pytest.fixture
def ctx(session: Session) -> SwapContext:
    return SwapContext(load_reference(session), load_swaps(session), load_costs(session),
                       Assumptions())  # fmt: skip


def test_m25_to_ggbs_by_hand(ctx: SwapContext) -> None:
    items = [EngineItem(1, "RCC M25 footings", "foundation", 120, "m3", "CONC_M25")]
    ev = {e.code: e for e in evaluate_swaps(items, {}, ctx)}["M25_GGBS"]
    # Baseline: A1-A3 120 x 333.39 = 40,006.8 ; A4 924.48 ; A5w 2,154.28 ; A5s 2% = 800.14
    assert ev.baseline_kgco2e == pytest.approx(43_885.70, abs=0.02)
    # GGBS50: A1-A3 120 x 188.32 = 22,598.4. A4 is unchanged (same density), so the saving
    # is the A1-A3 difference grossed up by waste and site energy:
    # 17,408.4 x (1 + 0.05/0.95 + 0.02) = 18,672.80
    assert ev.saved_kgco2e == pytest.approx(18_672.80, abs=0.05)
    assert ev.saved_share == pytest.approx(18_672.80 / 43_885.70, rel=1e-4)
    # Cost: 120 x Rs 5,700 -> 120 x Rs 5,650 : Rs 6,84,000 -> Rs 6,78,000, delta -6,000
    assert (ev.cost_before_inr, ev.cost_after_inr) == (684_000, 678_000)
    assert ev.cost_delta_inr == -6_000
    assert ev.inr_per_tco2e == pytest.approx(-6_000 / 18.6728, rel=1e-4)
    assert ev.cost_status == "indicative"
    assert ev.factor_status == "needs_verification"


def test_brick_to_aac_keeps_wall_volume(ctx: SwapContext) -> None:
    brick = EngineItem(2, "Brick masonry", "walls", 100, "m3", "CLAY_BRICK")
    aac = substitute(brick, ctx.swaps["BRICK_AAC"], ctx.ref.materials)
    assert (aac.quantity, aac.unit, aac.material_code) == (100, "m3", "AAC_BLOCK")
    ev = {e.code: e for e in evaluate_swaps([brick], {}, ctx)}["BRICK_AAC"]
    # A1-A3: brick 100 x 1500 kg x 0.213 = 31,950 ; AAC 100 x 625 kg x 0.28 = 17,500
    # A4 (50 km road): brick 150 t -> 802.5 ; AAC 62.5 t -> 334.375
    # A5w (10%): x 1/9 ; A5s: 2% of A1-A3
    saved = (
        (31_950 + 802.5) * (1 + 1 / 9)
        + 0.02 * 31_950
        - ((17_500 + 334.375) * (1 + 1 / 9) + 0.02 * 17_500)
    )
    assert ev.saved_kgco2e == pytest.approx(saved, abs=0.01)
    # Cost: 100 m3 x 500 bricks x Rs 9 = 4,50,000 ; 100 m3 AAC x Rs 4,300 = 4,30,000
    assert ev.cost_delta_inr == pytest.approx(-20_000)


def test_half_brick_wall_in_m2_swaps_by_volume(ctx: SwapContext) -> None:
    wall = EngineItem(3, "Half brick wall", "walls", 86, "m2", "CLAY_BRICK", thickness_m=0.115)
    aac = substitute(wall, ctx.swaps["BRICK_AAC"], ctx.ref.materials)
    assert aac.quantity == pytest.approx(9.89)
    assert aac.unit == "m3"


def test_rebar_swap_keeps_mass(ctx: SwapContext) -> None:
    rebar = EngineItem(4, "TMT", "structure", 9.8, "t", "REBAR_BF")
    ev = {e.code: e for e in evaluate_swaps([rebar], {}, ctx)}["REBAR_EAF"]
    # A1-A3: 9,800 x (1.99 - 0.76) = 12,054 ; A4 unchanged ; x (1 + 0.05/0.95 + 0.02)
    assert ev.saved_kgco2e == pytest.approx(12_054 * (1 + 0.05 / 0.95 + 0.02), abs=0.01)
    assert ev.cost_delta_inr == pytest.approx(9_800 * (60 - 62))


def test_swaps_are_ranked_and_only_applicable_ones_listed(ctx: SwapContext) -> None:
    items = [
        EngineItem(1, "RCC M25", "structure", 120, "m3", "CONC_M25"),
        EngineItem(2, "Brick", "walls", 100, "m3", "CLAY_BRICK"),
    ]
    evs = evaluate_swaps(items, {}, ctx)
    codes = [e.code for e in evs]
    assert set(codes) == {"M25_GGBS", "M25_FA", "BRICK_AAC", "BRICK_FLYASH"}
    assert [e.saved_kgco2e for e in evs] == sorted((e.saved_kgco2e for e in evs), reverse=True)


def test_scenario_combines_applied_swaps(ctx: SwapContext) -> None:
    items = [
        EngineItem(1, "RCC M25", "structure", 120, "m3", "CONC_M25"),
        EngineItem(2, "Brick", "walls", 100, "m3", "CLAY_BRICK"),
    ]
    evs = {e.code: e for e in evaluate_swaps(items, {}, ctx)}
    sc = scenario(items, {1: "M25_GGBS", 2: "BRICK_AAC"}, ctx)
    # Swaps act on different lines, so savings add up exactly.
    assert sc.saved_kgco2e == pytest.approx(
        evs["M25_GGBS"].saved_kgco2e + evs["BRICK_AAC"].saved_kgco2e
    )
    assert sc.cost_delta_inr == pytest.approx(-6_000 - 20_000)
    assert sc.applied == ["BRICK_AAC", "M25_GGBS"]
    none = scenario(items, {}, ctx)
    assert none.saved_kgco2e == 0 and none.cost_delta_inr == 0


def test_unconvertible_line_is_reported_not_crashed(ctx: SwapContext) -> None:
    items = [EngineItem(1, "Brick", "walls", 1, "ls", "CLAY_BRICK")]
    ev = evaluate_swaps(items, {}, ctx)[0]
    assert ev.problems
