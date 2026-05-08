import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Float, Numeric
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.branch import Branch
    from app.models.medicine import Medicine
    from app.models.sale import Sale
    from app.models.order import Order
    from app.models.payment import Payment
    from app.models.debt import Debt
    from app.models.tariff import TariffPlan
    from app.models.region import Region, District


def utcnow():
    return datetime.now(timezone.utc)


class Pharmacy(Base):
    __tablename__ = "pharmacies"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    inn: Mapped[str | None] = mapped_column(String(50), nullable=True)
    license: Mapped[str | None] = mapped_column(String(100), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    director_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    director_phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    region_id: Mapped[str | None] = mapped_column(String, ForeignKey("regions.id", ondelete="SET NULL"), nullable=True)
    district_id: Mapped[str | None] = mapped_column(String, ForeignKey("districts.id", ondelete="SET NULL"), nullable=True)
    region_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    district_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    payment_code: Mapped[str | None] = mapped_column(String(100), nullable=True)
    tariff_plan_id: Mapped[str | None] = mapped_column(String, ForeignKey("tariff_plans.id", ondelete="SET NULL"), nullable=True)
    subscription_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    subscription_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # optional per-tenant database URL for this pharmacy (separate DB storing medicines/sales)
    tenant_db_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    region: Mapped["Region"] = relationship("Region")
    district: Mapped["District"] = relationship("District")
    tariff_plan: Mapped["TariffPlan"] = relationship("TariffPlan")
    branches: Mapped[List["Branch"]] = relationship("Branch", back_populates="pharmacy", cascade="all, delete-orphan")
    staff: Mapped[List["User"]] = relationship("User", back_populates="pharmacy", foreign_keys="[User.pharmacy_id]")
    medicines: Mapped[List["Medicine"]] = relationship("Medicine", back_populates="pharmacy")
    sales: Mapped[List["Sale"]] = relationship("Sale", back_populates="pharmacy")
    orders: Mapped[List["Order"]] = relationship("Order", back_populates="pharmacy")
    payments: Mapped[List["Payment"]] = relationship("Payment", back_populates="pharmacy")
    debts: Mapped[List["Debt"]] = relationship("Debt", back_populates="pharmacy")
