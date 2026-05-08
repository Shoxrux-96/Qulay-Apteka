import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.pharmacy import Pharmacy
    from app.models.region import Region, District
    from app.models.user import User
    from app.models.medicine import Medicine, InventoryLog
    from app.models.sale import Sale


def utcnow():
    return datetime.now(timezone.utc)


class Branch(Base):
    __tablename__ = "branches"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    pharmacy_id: Mapped[str] = mapped_column(String, ForeignKey("pharmacies.id", ondelete="CASCADE"), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    region_id: Mapped[str | None] = mapped_column(String, ForeignKey("regions.id", ondelete="SET NULL"), nullable=True)
    district_id: Mapped[str | None] = mapped_column(String, ForeignKey("districts.id", ondelete="SET NULL"), nullable=True)
    region_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    district_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    stir: Mapped[str | None] = mapped_column(String(9), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    pharmacy: Mapped["Pharmacy"] = relationship("Pharmacy", back_populates="branches")
    region: Mapped["Region"] = relationship("Region")
    district: Mapped["District"] = relationship("District")
    staff: Mapped[List["User"]] = relationship("User", back_populates="branch")
    medicines: Mapped[List["Medicine"]] = relationship("Medicine", back_populates="branch")
    inventory_logs: Mapped[List["InventoryLog"]] = relationship("InventoryLog", back_populates="branch")
    sales: Mapped[List["Sale"]] = relationship("Sale", back_populates="branch")
