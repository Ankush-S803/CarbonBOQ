import pytest

from app.units import normalise_unit


@pytest.mark.parametrize(
    ("raw", "unit", "mult"),
    [
        ("Cum", "m3", 1.0),
        ("Cu.M.", "m3", 1.0),
        ("m³", "m3", 1.0),
        ("Sqm", "m2", 1.0),
        ("Sq.m", "m2", 1.0),
        ("Sqmt", "m2", 1.0),
        ("MT", "t", 1.0),  # metric tonne in Indian BOQs, not metre
        ("Kgs", "kg", 1.0),
        ("Nos.", "nos", 1.0),
        ("Bags", "bag", 1.0),
        ("RMT", "m", 1.0),
        ("LS", "ls", 1.0),
        ("cft", "m3", 0.0283168),
        ("SFT", "m2", 0.092903),
        ("Qtl", "kg", 100.0),
    ],
)
def test_unit_aliases(raw: str, unit: str, mult: float) -> None:
    assert normalise_unit(raw) == (unit, pytest.approx(mult))


def test_unknown_unit() -> None:
    assert normalise_unit("bundles") == (None, 1.0)
    assert normalise_unit("") == (None, 1.0)
    assert normalise_unit(None) == (None, 1.0)
