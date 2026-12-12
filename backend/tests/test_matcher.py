from collections.abc import Sequence

import numpy as np
import pytest

from app.matcher import (
    LOW_CONFIDENCE,
    EmbeddingRanker,
    Matcher,
    build_matcher,
    normalise,
    rule_match,
)
from app.materials import Material
from app.parser import extract_thickness_m, parse_boq
from app.seed import emission_factor_rows
from tests.samples import sample_bytes


def _materials() -> dict[str, Material]:
    out = {}
    for r in emission_factor_rows():
        out[r["code"]] = Material(
            code=r["code"],
            material=r["material"],
            category=r["category"],
            declared_unit=r["declared_unit"],
            kgco2e_per_unit=r["kgco2e_per_unit"],
            density_kg_m3=r["density_kg_m3"],
            default_thickness_m=r["default_thickness_m"],
            kg_per_m2=r["kg_per_m2"],
            kg_per_unit=r["kg_per_unit"],
            units_per_m3=r["units_per_m3"],
            aliases=tuple(a for a in r["aliases"].split("|") if a),
        )
    return out


MATERIALS = _materials()
MATCHER = Matcher(MATERIALS)


def test_normalise_common_boq_spellings() -> None:
    assert normalise("R.C.C. work M-25 grade") == "rcc work m25 grade"
    assert normalise("P.C.C. 1:3:6") == "pcc 1:3:6"
    assert normalise("Steel reinforcment Fe 500") == "steel reinforcement fe500"


@pytest.mark.parametrize(
    ("description", "unit", "code"),
    [
        ("RCC M25 in columns", "m3", "CONC_M25"),
        ("R.C.C. M-30 in slab", "m3", "CONC_M30"),
        ("PCC 1:4:8 below footings", "m3", "CONC_M7_5"),
        ("P.C.C. 1:2:4 in DPC", "m3", "CONC_M15"),
        ("Ready mix M30 concrete with 50% GGBS", "m3", "CONC_M30_GGBS50"),
        ("RMC M25 with fly ash", "m3", "CONC_M25_FA30"),
        ("TMT Fe500D reinforcement", "kg", "REBAR_BF"),
        ("Steel reinforcment TMT Fe 500", "kg", "REBAR_BF"),
        ("Structural steel in trusses (ISMB)", "t", "STEEL_SECTION"),
        ("Burnt clay brick masonry in CM 1:6", "m3", "CLAY_BRICK"),
        ("Fly ash bricks 230mm wall", "nos", "FLYASH_BRICK"),
        ("AAC block masonry 200 mm thk", "m2", "AAC_BLOCK"),
        ("Concrete paver blocks 80 mm thick", "m2", "CONCRETE_BLOCK"),
        ("Internal cement plaster 12 mm thick in CM 1:6", "m2", "MORTAR_1_6"),
        ("External plaster 20 mm in CM 1:4", "m2", "MORTAR_1_4"),
        ("Cement OPC 53 grade for masonry & plaster", "bag", "CEMENT_OPC"),
        ("PPC cement", "bag", "CEMENT_PPC"),
        ("Vitrified tile flooring 600x600", "m2", "CERAMIC_TILE"),
        ("Kota stone flooring 25 mm", "m2", "NATURAL_STONE"),
        ("Acrylic emulsion paint two coats", "m2", "PAINT"),
        ("Aluminium sliding windows", "m2", "ALUMINIUM_SECTION"),
        ("UPVC windows", "m2", "UPVC"),
        ("Clear float glass 5 mm", "m2", "FLOAT_GLASS"),
        ("Flush door shutters 35 mm", "m2", "FLUSH_DOOR"),
        ("APP waterproofing membrane on terrace", "m2", "BITUMEN"),
        ("Sand filling in plinth", "m3", "SAND"),
        ("Earthwork in excavation", "m3", "OUT_OF_SCOPE"),
        ("Centering and shuttering for slabs", "m2", "OUT_OF_SCOPE"),
    ],
)
def test_known_descriptions(description: str, unit: str, code: str) -> None:
    res = MATCHER.match(description, unit, extract_thickness_m(description))
    assert res.code == code
    assert res.confidence >= LOW_CONFIDENCE
    assert res.candidates[0].code == code
    assert len(res.candidates) == 3


def test_concrete_without_grade_is_low_confidence() -> None:
    res = MATCHER.match("RCC in lintels", "m3")
    assert res.code == "CONC_M20"
    assert res.low_confidence
    assert "assumed M20" in res.note


def test_blend_without_factor_falls_back_to_opc_and_says_so() -> None:
    res = MATCHER.match("M35 concrete with GGBS", "m3")
    assert res.code == "CONC_M35"
    assert res.low_confidence
    assert "No blended M35" in res.note


def test_m2_item_without_thickness_asks_for_one() -> None:
    res = MATCHER.match("AAC block masonry", "m2")
    assert res.code == "AAC_BLOCK"
    assert res.low_confidence


def test_unconvertible_unit_lowers_confidence() -> None:
    res = MATCHER.match("TMT reinforcement", "ls")
    assert res.code == "REBAR_BF"
    assert res.low_confidence
    assert "cannot be converted" in res.note


def test_no_match_is_left_unmatched_not_forced() -> None:
    res = MATCHER.match("Internal electrical wiring complete", "ls")
    assert res.code is None
    assert res.method == "none"
    assert res.low_confidence


def test_fuzzy_fallback_handles_unruled_wording() -> None:
    res = MATCHER.match("Kerb stone", "m")
    assert res.method == "tfidf"
    assert res.code == "NATURAL_STONE"


def test_ranker_alone_tolerates_typos() -> None:
    ranked = MATCHER.ranker.rank(normalise("vitrifed tiels flooring"))
    assert ranked[0].code == "CERAMIC_TILE"


def test_rule_layer_never_returns_unknown_codes() -> None:
    assert rule_match("rcc m90 in piles", set(MATERIALS)) is None


def test_every_sample_line_matches_or_is_flagged() -> None:
    for name in ("small_residential.csv", "three_storey_building.xlsx", "messy_boq.xlsx"):
        for item in parse_boq(name, sample_bytes(name)).items:
            res = MATCHER.match(item.description, item.unit, item.thickness_m)
            assert res.code is not None or res.low_confidence


class FakeEmbedder:
    """Bag-of-words embedder: lets us test the embeddings path without a model download."""

    def __init__(self) -> None:
        self.vocab: dict[str, int] = {}

    def encode(self, texts: Sequence[str]) -> np.ndarray:
        rows = []
        for t in texts:
            vec = np.zeros(512)
            for w in t.replace(";", " ").split():
                idx = self.vocab.setdefault(w, len(self.vocab) % 512)
                vec[idx] += 1
            rows.append(vec)
        return np.vstack(rows)


def test_embedding_ranker_is_used_when_given() -> None:
    in_scope = [m for m in MATERIALS.values() if not m.is_out_of_scope]
    matcher = Matcher(MATERIALS, EmbeddingRanker(in_scope, FakeEmbedder()))
    assert matcher.method == "embeddings"
    res = matcher.match("supply of siporex blocks", "m3")  # caught by rule
    assert res.code == "AAC_BLOCK"
    ranked = matcher.ranker.rank("glazing float glass")
    assert ranked[0].code == "FLOAT_GLASS"


def test_embeddings_mode_without_library_falls_back_to_tfidf() -> None:
    matcher = build_matcher(MATERIALS, mode="embeddings", model="not-installed")
    assert matcher.method == "tfidf"
