"""Match BOQ descriptions to materials, with a confidence score.

Layers, in order:
1. Rules for wording that is regular in Indian BOQs and must be exact: concrete grade
   (M25, M-25, "1:2:4" nominal mixes), blended binders (GGBS, fly ash), reinforcement,
   masonry types, out-of-scope work (excavation, shuttering).
2. A semantic/lexical ranker over every material's name and aliases. The default is TF-IDF
   on character n-grams blended with RapidFuzz token matching: no API key, no download,
   tolerant of typos ("reinforcment"). With CARBONBOQ_MATCHER=embeddings and
   sentence-transformers installed, sentence embeddings replace TF-IDF.

Confidence is 0-1. Below LOW_CONFIDENCE the UI asks the user to confirm the match; below
NO_MATCH the line is left unmatched rather than forced onto a wrong material.
"""

import logging
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

import numpy as np
from rapidfuzz import fuzz
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.conversion import can_convert
from app.materials import Material

log = logging.getLogger(__name__)

LOW_CONFIDENCE = 0.6
NO_MATCH = 0.3


@dataclass
class Candidate:
    code: str
    score: float


@dataclass
class MatchResult:
    code: str | None
    confidence: float
    method: str  # rule | tfidf | embeddings | none
    candidates: list[Candidate] = field(default_factory=list)
    note: str = ""

    @property
    def low_confidence(self) -> bool:
        return self.code is None or self.confidence < LOW_CONFIDENCE


# ------------------------------------------------------------------ normalisation

_REPLACEMENTS = [
    (r"\br\.\s*c\.\s*c\.?", "rcc"),
    (r"\bp\.\s*c\.\s*c\.?", "pcc"),
    (r"\bc\.\s*m\.?\s*(?=1\s*:)", "cm "),
    (r"\bm\s*[- ]\s*(\d{2}(?:\.5)?)\b", r"m\1"),
    (r"\bm\s*7\.5\b", "m7.5"),
    (r"\bfe\s*[- ]?\s*(\d{3})", r"fe\1"),
    (r"reinforcment|reinforcemnt|reinforcement", "reinforcement"),
    (r"\s+", " "),
]


def normalise(text: str) -> str:
    s = text.lower()
    for pat, rep in _REPLACEMENTS:
        s = re.sub(pat, rep, s)
    return s.strip()


# ------------------------------------------------------------------ rules

_NOMINAL_MIX = {"1:4:8": "M7.5", "1:3:6": "M10", "1:2:4": "M15", "1:1.5:3": "M20"}
_GRADE_CODE = {"M7.5": "CONC_M7_5"}
_CONCRETE_WORD = re.compile(r"\b(rcc|pcc|concrete|rmc|ready ?mix|design mix)\b")
_NOT_CONCRETE = re.compile(r"paver|concrete block|cement block|solid block|hollow block|aac")
_GRADE = re.compile(r"\bm(7\.5|\d{2})\b")
_MIX = re.compile(r"\b1\s*:\s*(1\.5|[1-4])\s*:\s*(3|4|6|8)\b")
_GGBS = re.compile(r"ggbs|ggbfs|\bslag\b|\bpsc\b")
_FLYASH = re.compile(r"fly ?ash|\bpfa\b|\bppc\b")

_OUT_OF_SCOPE = re.compile(
    r"excavat|earth ?work|back ?fill|dewater|disposal|shuttering|formwork|centering|"
    r"curing|scaffold|anti.?termite|site clearance|setting out|surveying|demolition|"
    r"dismantl"
)


def _concrete_rule(text: str, codes: set[str]) -> tuple[str, float, str] | None:
    if not _CONCRETE_WORD.search(text) and not _GRADE.search(text) and not _MIX.search(text):
        return None
    if _NOT_CONCRETE.search(text):
        return None
    grade = None
    conf = 0.95
    gm = _GRADE.search(text)
    if gm:
        grade = f"M{gm.group(1)}"
    else:
        mm = _MIX.search(text)
        if mm:
            grade = _NOMINAL_MIX.get(f"1:{mm.group(1)}:{mm.group(2)}")
            conf = 0.9
    if grade is None:
        if not _CONCRETE_WORD.search(text):
            return None
        # Concrete with no grade: lean concrete for PCC, M20 for RCC; ask the user.
        grade = "M10" if "pcc" in text or "lean" in text else "M20"
        conf = 0.5
        note = f"No concrete grade in the description; assumed {grade}."
    else:
        note = ""
    base = _GRADE_CODE.get(grade, f"CONC_{grade}")
    if _GGBS.search(text):
        code = f"{base}_GGBS50"
    elif _FLYASH.search(text):
        code = f"{base}_FA30"
    else:
        code = base
    if code not in codes:
        if base in codes:
            note = (note + f" No blended {grade} factor; used OPC {grade}.").strip()
            return base, min(conf, 0.55), note
        # Grade outside the table: nearest available grade.
        return None
    return code, conf, note


_RULES: list[tuple[str, str, float]] = [
    # (pattern, code, confidence) - evaluated after concrete and out-of-scope rules
    (r"cement\b.*(?:bag|opc|53|43|grade)|\bopc\b|\bppc\b|portland cement", "CEMENT_OPC", 0.85),
    (r"fly ?ash brick|fal-?g", "FLYASH_BRICK", 0.92),
    (r"\baac\b|autoclaved aerated|aircrete|siporex|aerocon", "AAC_BLOCK", 0.92),
    (r"paver|solid (?:concrete )?block|hollow (?:concrete )?block|concrete block|cement block",
     "CONCRETE_BLOCK", 0.75),
    (r"\bbrick", "CLAY_BRICK", 0.88),
    (r"reinforcement|\btmt\b|\bfe(?:415|500|550)d?\b|\brebar|\bhysd\b|tor steel",
     "REBAR_BF", 0.93),
    (r"structural steel|\bismb\b|\bismc\b|\bisa\b|steel (?:section|beam|truss|railing|grill)",
     "STEEL_SECTION", 0.85),
    (r"gypsum|plaster of paris|\bpop\b|punning", "GYPSUM_PLASTER", 0.85),
    (r"plaster.*\b1\s*:\s*4\b|\bcm 1\s*:\s*4\b.*plaster|mortar.*1\s*:\s*4", "MORTAR_1_4", 0.88),
    (r"plaster|mortar|\bcm 1\s*:\s*6\b", "MORTAR_1_6", 0.85),
    (r"vitrified|ceramic|glazed tile|\btiles?\b|tiling|dado", "CERAMIC_TILE", 0.88),
    (r"granite|kota|kotah|marble|sandstone|stone (?:flooring|slab|cladding)",
     "NATURAL_STONE", 0.85),
    (r"\bpaint|emulsion|distemper|weather ?coat|primer|enamel", "PAINT", 0.85),
    (r"upvc|\bpvc\b.*window", "UPVC", 0.88),
    (r"alumin", "ALUMINIUM_SECTION", 0.85),
    (r"float glass|\bglass\b|glazing", "FLOAT_GLASS", 0.85),
    (r"flush door|door shutter|plywood|block ?board", "FLUSH_DOOR", 0.85),
    (r"\bsal\b|teak|hardwood|chowkhat|door frame|wooden frame", "TIMBER_HARDWOOD", 0.8),
    (r"water ?proof.*(membrane|app|bitumen)|bitumen|app membrane|tar felt", "BITUMEN", 0.85),
    (r"sand filling|filling .*sand|\bsand\b", "SAND", 0.8),
    (r"soling|aggregate|\bwbm\b|\bgsb\b|brick bat", "AGGREGATE", 0.75),
]  # fmt: skip


def rule_match(text: str, codes: set[str]) -> tuple[str, float, str] | None:
    """Return (code, confidence, note) from the rule layer, or None."""
    conc = _concrete_rule(text, codes)
    if conc:
        return conc
    if _OUT_OF_SCOPE.search(text) and "OUT_OF_SCOPE" in codes:
        return "OUT_OF_SCOPE", 0.9, "Site activity or temporary work: no permanent material."
    for pattern, code, conf in _RULES:
        if re.search(pattern, text) and code in codes:
            if code == "CEMENT_OPC" and _FLYASH.search(text):
                return "CEMENT_PPC", conf, ""
            return code, conf, ""
    return None


# ------------------------------------------------------------------ rankers


class Embedder(Protocol):
    def encode(self, texts: Sequence[str]) -> Any: ...


class Ranker(Protocol):
    method: str

    def rank(self, text: str) -> list[Candidate]: ...


def _doc(m: Material) -> str:
    return " ; ".join([m.material.lower(), *m.aliases])


class LexicalRanker:
    """TF-IDF over character n-grams, blended with RapidFuzz alias matching."""

    method = "tfidf"

    def __init__(self, materials: Sequence[Material]):
        self.materials = list(materials)
        self.vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)
        self.matrix = self.vectorizer.fit_transform([_doc(m) for m in self.materials])

    def rank(self, text: str) -> list[Candidate]:
        sims = cosine_similarity(self.vectorizer.transform([text]), self.matrix)[0]
        out = []
        for m, sim in zip(self.materials, sims, strict=True):
            names = [m.material.lower(), *m.aliases]
            fz = max(fuzz.token_set_ratio(text, a) for a in names) / 100.0
            # partial_ratio rewards an alias appearing inside a long description.
            pz = max(fuzz.partial_ratio(a, text) for a in names if len(a) >= 4) / 100.0
            score = 0.45 * float(sim) + 0.25 * fz + 0.30 * (pz if pz > 0.85 else pz * 0.5)
            out.append(Candidate(m.code, round(min(score, 1.0), 3)))
        out.sort(key=lambda c: c.score, reverse=True)
        return out


class EmbeddingRanker:
    """Cosine similarity of sentence embeddings (sentence-transformers or any Embedder)."""

    method = "embeddings"

    def __init__(self, materials: Sequence[Material], embedder: Embedder):
        self.materials = list(materials)
        self.embedder = embedder
        self.vectors = self._norm(np.asarray(embedder.encode([_doc(m) for m in self.materials])))

    @staticmethod
    def _norm(v: np.ndarray) -> np.ndarray:
        n = np.linalg.norm(v, axis=1, keepdims=True)
        n[n == 0] = 1.0
        return v / n

    def rank(self, text: str) -> list[Candidate]:
        q = self._norm(np.asarray(self.embedder.encode([text])))
        sims = (self.vectors @ q.T).ravel()
        out = [
            Candidate(m.code, round(float(max(s, 0.0)), 3))
            for m, s in zip(self.materials, sims, strict=True)
        ]  # noqa: E501
        out.sort(key=lambda c: c.score, reverse=True)
        return out


def load_sentence_transformer(model_name: str) -> Embedder | None:
    """Optional dependency. Returns None (and the TF-IDF ranker is used) if unavailable."""
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError:
        log.warning("sentence-transformers not installed; using TF-IDF matcher")
        return None
    try:
        model: Embedder = SentenceTransformer(model_name)
        return model
    except Exception as exc:  # model download blocked, etc.
        log.warning("could not load embedding model %s (%s); using TF-IDF", model_name, exc)
        return None


# ------------------------------------------------------------------ matcher


class Matcher:
    def __init__(self, materials: dict[str, Material], ranker: Ranker | None = None):
        self.materials = materials
        self.codes = set(materials)
        in_scope = [m for m in materials.values() if not m.is_out_of_scope]
        self.ranker: Ranker = ranker or LexicalRanker(in_scope)

    @property
    def method(self) -> str:
        return self.ranker.method

    def match(self, description: str, unit: str, thickness_m: float | None = None) -> MatchResult:
        text = normalise(description)
        ranked = self.ranker.rank(text)
        rule = rule_match(text, self.codes)
        if rule:
            code, conf, note = rule
            method = "rule"
        elif ranked and ranked[0].score >= NO_MATCH:
            code, conf, note = ranked[0].code, ranked[0].score, ""
            method = self.ranker.method
        else:
            return MatchResult(
                None,
                ranked[0].score if ranked else 0.0,
                "none",
                ranked[:3],
                "No material matched with enough confidence; choose one or leave excluded.",
            )
        m = self.materials[code]
        if unit in {"ls", "unknown", "l", "kWh", "m"}:
            conf = min(conf, 0.3)
            note = (note + f" Unit '{unit}' cannot be converted to material quantity.").strip()
        elif not can_convert(unit, m, thickness_m):
            conf = min(conf, 0.4)
            note = (note + f" Unit '{unit}' cannot be converted for {m.material}.").strip()
        candidates = [Candidate(code, round(conf, 3))]
        candidates += [c for c in ranked if c.code != code][:2]
        return MatchResult(code, round(conf, 3), method, candidates, note)


def build_matcher(materials: dict[str, Material], mode: str = "tfidf", model: str = "") -> Matcher:
    if mode == "embeddings":
        embedder = load_sentence_transformer(model)
        if embedder is not None:
            in_scope = [m for m in materials.values() if not m.is_out_of_scope]
            return Matcher(materials, EmbeddingRanker(in_scope, embedder))
    return Matcher(materials)
