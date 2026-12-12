"""Parser -> matcher -> engine on the sample BOQs."""

from sqlalchemy.orm import Session

from app.engine import EngineItem, ProjectResult, calculate_project
from app.matcher import Matcher
from app.parser import parse_boq
from app.reference import load_reference
from tests.samples import sample_bytes


def run_sample(session: Session, name: str) -> ProjectResult:
    ref = load_reference(session)
    matcher = Matcher(ref.materials)
    items = []
    for n, p in enumerate(parse_boq(name, sample_bytes(name)).items):
        m = matcher.match(p.description, p.unit, p.thickness_m)
        items.append(EngineItem(n, p.description, p.element, p.quantity, p.unit, m.code,
                                p.thickness_m, m.confidence))  # fmt: skip
    return calculate_project(items, ref.materials, ref.defaults, ref.activity)


def test_three_storey_is_in_a_plausible_range(session: Session) -> None:
    res = run_sample(session, "three_storey_building.xlsx")
    # About 900 m2 built-up. Published A1-A5 intensities for RCC-frame buildings are
    # typically a few hundred kgCO2e/m2; this only guards against unit blunders (x1000).
    per_m2 = res.total_kgco2e / 900
    assert 150 < per_m2 < 800, per_m2
    assert res.coverage.errors == 0
    assert res.coverage.unmatched == 1  # the LS electrical item
    top = {g.key for g in res.by_element[:2]}
    assert top <= {"structure", "foundation", "walls"}


def test_every_sample_calculates_without_errors(session: Session) -> None:
    for name in ("small_residential.csv", "messy_boq.xlsx"):
        res = run_sample(session, name)
        assert res.total_kgco2e > 0
        assert res.coverage.errors == 0, [i.message for i in res.items if i.status == "error"]


def test_messy_sample_surfaces_low_confidence(session: Session) -> None:
    res = run_sample(session, "messy_boq.xlsx")
    assert res.coverage.low_confidence == 1  # "R.C.C. in lintels and chajja": no grade
    assert res.coverage.unmatched == 1  # "Misc. items as directed"
