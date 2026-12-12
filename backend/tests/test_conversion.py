import pytest

from app.conversion import ConversionError, can_convert, convert, to_kg, to_m3
from app.materials import Material

BRICK = Material("CLAY_BRICK", "Brick", "masonry", "kg", 0.213, kg_per_unit=3.0, units_per_m3=500)
AAC = Material("AAC_BLOCK", "AAC", "masonry", "kg", 0.28, density_kg_m3=625)
CONC = Material("CONC_M25", "M25", "concrete", "m3", 333.39, density_kg_m3=2400,
                default_thickness_m=0.1)  # fmt: skip
PAINT = Material("PAINT", "Paint", "paint", "kg", 2.12, kg_per_m2=0.25)
CEMENT = Material("CEMENT_OPC", "OPC", "cement", "kg", 0.912, density_kg_m3=1440, kg_per_unit=50)
ALU = Material("ALU", "Alu", "aluminium", "kg", 13.1, density_kg_m3=2700, kg_per_m2=8.0)


def test_brickwork_volume_to_mass() -> None:
    # 1 m3 brickwork = 500 bricks x 3.0 kg = 1500 kg
    assert to_kg(1, "m3", BRICK) == 1500
    assert to_kg(2000, "nos", BRICK) == 6000
    # 86 m2 of half-brick wall at 115 mm = 9.89 m3 -> 14,835 kg
    assert to_kg(86, "m2", BRICK, 0.115) == pytest.approx(14835)


def test_masonry_volume_from_bricks() -> None:
    assert to_m3(18500, "nos", BRICK) == pytest.approx(37.0)


def test_area_with_thickness() -> None:
    assert convert(115.2, "m2", "m3", AAC, 0.2) == pytest.approx(23.04)
    assert convert(10, "m2", "m3", CONC) == pytest.approx(1.0)  # default 100 mm


def test_kg_per_m2_wins_over_thickness() -> None:
    # "Aluminium windows with 5 mm glass": the 5 mm is the glass, not the frame.
    assert to_kg(10, "m2", ALU, 0.005) == 80
    assert to_kg(610, "m2", PAINT) == pytest.approx(152.5)


def test_tonnes_and_bags() -> None:
    assert convert(9.8, "t", "kg", BRICK) == 9800
    assert convert(410, "bag", "kg", CEMENT) == 20500
    assert convert(20500, "kg", "bag", CEMENT) == 410


def test_missing_data_raises_instead_of_guessing() -> None:
    with pytest.raises(ConversionError):
        convert(10, "m2", "m3", AAC)  # no thickness anywhere
    with pytest.raises(ConversionError):
        convert(5, "ls", "kg", BRICK)
    assert not can_convert("m2", AAC)
    assert can_convert("m2", AAC, 0.2)
