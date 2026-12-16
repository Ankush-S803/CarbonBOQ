"""Database schema. Reference data (factors, costs, swaps) is seeded from app/data/*.csv."""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

VERIFICATION_STATUSES = ("cited", "needs_verification", "n/a")


class EmissionFactor(Base):
    """A1-A3 factor for one material, plus the physical data needed to convert BOQ units."""

    __tablename__ = "emission_factors"

    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    material: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40), index=True)
    declared_unit: Mapped[str] = mapped_column(String(10))  # kg | m3 | m2 | nos
    kgco2e_per_unit: Mapped[float] = mapped_column(Float)
    stage: Mapped[str] = mapped_column(String(10), default="A1-A3")
    density_kg_m3: Mapped[float | None] = mapped_column(Float)
    default_thickness_m: Mapped[float | None] = mapped_column(Float)
    kg_per_m2: Mapped[float | None] = mapped_column(Float)
    kg_per_unit: Mapped[float | None] = mapped_column(Float)
    units_per_m3: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(200))
    source_detail: Mapped[str] = mapped_column(Text, default="")
    year: Mapped[int | None] = mapped_column(Integer)
    region: Mapped[str] = mapped_column(String(80), default="")
    status: Mapped[str] = mapped_column(String(30))
    aliases: Mapped[str] = mapped_column(Text, default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    derivation: Mapped[str] = mapped_column(Text, default="")


class ActivityFactor(Base):
    """Factors for transport (per tonne.km) and site energy (per kWh, per litre)."""

    __tablename__ = "activity_factors"

    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    description: Mapped[str] = mapped_column(String(200))
    unit: Mapped[str] = mapped_column(String(10))
    kgco2e_per_unit: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(200))
    source_detail: Mapped[str] = mapped_column(Text, default="")
    year: Mapped[int | None] = mapped_column(Integer)
    region: Mapped[str] = mapped_column(String(80), default="")
    status: Mapped[str] = mapped_column(String(30))
    notes: Mapped[str] = mapped_column(Text, default="")


class CategoryDefault(Base):
    """A4 transport distance/mode and A5 wastage rate, per material category (assumptions)."""

    __tablename__ = "category_defaults"

    category: Mapped[str] = mapped_column(String(40), primary_key=True)
    a4_distance_km: Mapped[float] = mapped_column(Float)
    a4_mode: Mapped[str] = mapped_column(String(40))
    a5_waste_rate: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30))
    notes: Mapped[str] = mapped_column(Text, default="")


class CostRate(Base):
    __tablename__ = "cost_rates"

    material_code: Mapped[str] = mapped_column(
        ForeignKey("emission_factors.code", ondelete="CASCADE"), primary_key=True
    )
    unit: Mapped[str] = mapped_column(String(10))
    rate_inr: Mapped[float] = mapped_column(Float)
    basis: Mapped[str] = mapped_column(String(60))
    source: Mapped[str] = mapped_column(Text)
    year: Mapped[int | None] = mapped_column(Integer)
    region: Mapped[str] = mapped_column(String(80), default="")
    status: Mapped[str] = mapped_column(String(30))


class SwapOption(Base):
    __tablename__ = "swap_options"

    code: Mapped[str] = mapped_column(String(40), primary_key=True)
    from_code: Mapped[str] = mapped_column(ForeignKey("emission_factors.code", ondelete="CASCADE"))
    to_code: Mapped[str] = mapped_column(ForeignKey("emission_factors.code", ondelete="CASCADE"))
    basis: Mapped[str] = mapped_column(String(10))  # volume | mass | area
    title: Mapped[str] = mapped_column(String(200))
    caveat: Mapped[str] = mapped_column(Text, default="")


def _now() -> datetime:
    return datetime.now(UTC)


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    filename: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    assumptions: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    parse_warnings: Mapped[list[str]] = mapped_column(JSON, default=list)

    items: Mapped[list["LineItem"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", order_by="LineItem.position"
    )


class LineItem(Base):
    __tablename__ = "line_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[str] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    row_ref: Mapped[str] = mapped_column(String(40), default="")
    section: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(Text)
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20))
    element: Mapped[str] = mapped_column(String(40))
    material_code: Mapped[str | None] = mapped_column(
        ForeignKey("emission_factors.code", ondelete="SET NULL"), nullable=True
    )
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    match_method: Mapped[str] = mapped_column(String(20), default="none")
    match_note: Mapped[str] = mapped_column(Text, default="", server_default="")
    candidates: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    thickness_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    user_edited: Mapped[bool] = mapped_column(Boolean, default=False)
    swap_code: Mapped[str | None] = mapped_column(
        ForeignKey("swap_options.code", ondelete="SET NULL"), nullable=True
    )

    project: Mapped[Project] = relationship(back_populates="items")


class SavedScenario(Base):
    """A named set of swaps for a project: which swap, if any, sits on each line."""

    __tablename__ = "saved_scenarios"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    project_id: Mapped[str] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(80))
    # line item id (as a string, JSON keys) -> swap code
    assignments: Mapped[dict[str, str]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
