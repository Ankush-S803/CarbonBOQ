"""Plain material records (decoupled from the ORM so the matcher and engine are easy to test)."""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EmissionFactor


@dataclass(frozen=True)
class Material:
    code: str
    material: str
    category: str
    declared_unit: str
    kgco2e_per_unit: float
    density_kg_m3: float | None = None
    default_thickness_m: float | None = None
    kg_per_m2: float | None = None
    kg_per_unit: float | None = None
    units_per_m3: float | None = None
    aliases: tuple[str, ...] = ()
    status: str = "cited"
    source: str = ""

    @property
    def is_out_of_scope(self) -> bool:
        return self.category == "excluded"


def from_row(r: EmissionFactor) -> Material:
    return Material(
        code=r.code,
        material=r.material,
        category=r.category,
        declared_unit=r.declared_unit,
        kgco2e_per_unit=r.kgco2e_per_unit,
        density_kg_m3=r.density_kg_m3,
        default_thickness_m=r.default_thickness_m,
        kg_per_m2=r.kg_per_m2,
        kg_per_unit=r.kg_per_unit,
        units_per_m3=r.units_per_m3,
        aliases=tuple(a.strip() for a in r.aliases.split("|") if a.strip()),
        status=r.status,
        source=r.source,
    )


def load_materials(session: Session) -> dict[str, Material]:
    rows = session.scalars(select(EmissionFactor).order_by(EmissionFactor.code)).all()
    return {r.code: from_row(r) for r in rows}
