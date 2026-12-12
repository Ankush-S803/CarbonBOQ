"""Load reference data from the database into plain objects for the engine."""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine import CategoryDefaults
from app.materials import Material, load_materials
from app.models import ActivityFactor, CategoryDefault


@dataclass(frozen=True)
class Reference:
    materials: dict[str, Material]
    defaults: dict[str, CategoryDefaults]
    activity: dict[str, float]


def load_reference(session: Session) -> Reference:
    defaults = {
        c.category: CategoryDefaults(c.category, c.a4_distance_km, c.a4_mode, c.a5_waste_rate)
        for c in session.scalars(select(CategoryDefault))
    }
    activity = {a.code: a.kgco2e_per_unit for a in session.scalars(select(ActivityFactor))}
    return Reference(load_materials(session), defaults, activity)
