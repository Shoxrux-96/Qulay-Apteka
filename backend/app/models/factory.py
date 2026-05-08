import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.marketplace import MarketplaceProduct, FactoryInventoryLog
    from app.models.region import Region, District
    from app.models.tariff import TariffPlan


def utcnow():
    return datetime.now(timezone.utc)


class Factory(Base):
    __tablename__ = "factories"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    type: Mapped[str] = mapped_column(String(50), default="manufacturer")
    inn: Mapped[str | None] = mapped_column(String(50), nullable=True)
    license: Mapped[str | None] = mapped_column(String(100), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    director_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    manufacturer_mark: Mapped[str | None] = mapped_column(String(100), nullable=True)
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    region_id: Mapped[str | None] = mapped_column(String, ForeignKey("regions.id", ondelete="SET NULL"), nullable=True)
    district_id: Mapped[str | None] = mapped_column(String, ForeignKey("districts.id", ondelete="SET NULL"), nullable=True)
    region_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    district_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    tariff_plan_id: Mapped[str | None] = mapped_column(String, ForeignKey("tariff_plans.id", ondelete="SET NULL"), nullable=True)
    # optional per-tenant database URL (e.g. postgres connection string)
    tenant_db_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    subscription_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    region: Mapped["Region"] = relationship("Region")
    tariff_plan: Mapped["TariffPlan"] = relationship("TariffPlan")
    district: Mapped["District"] = relationship("District")
    staff: Mapped[List["User"]] = relationship("User", back_populates="factory", foreign_keys="[User.factory_id]")
    marketplace_products: Mapped[List["MarketplaceProduct"]] = relationship("MarketplaceProduct", back_populates="factory")
    inventory_logs: Mapped[List["FactoryInventoryLog"]] = relationship("FactoryInventoryLog", back_populates="factory")
