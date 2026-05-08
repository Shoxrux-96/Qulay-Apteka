import uuid
from datetime import datetime, timezone, date
from typing import TYPE_CHECKING, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Integer, Numeric, Date
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.pharmacy import Pharmacy
    from app.models.branch import Branch
    from app.models.user import User
    from app.models.sale import SaleItem


def utcnow():
    return datetime.now(timezone.utc)


class Medicine(Base):
    __tablename__ = "medicines"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    generic_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    barcode: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    manufacturer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    unit: Mapped[str] = mapped_column(String(50), default="dona")
    unit_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    cost_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    stock_quantity: Mapped[float] = mapped_column(Numeric(15, 4), default=0)
    min_stock_level: Mapped[float] = mapped_column(Numeric(15, 4), default=10)
    expire_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    storage_temperature: Mapped[str | None] = mapped_column(String(100), nullable=True)
    storage_room: Mapped[str | None] = mapped_column(String(100), nullable=True)
    storage_shelf: Mapped[str | None] = mapped_column(String(50), nullable=True)
    storage_row: Mapped[str | None] = mapped_column(String(50), nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    requires_prescription: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    pharmacy_id: Mapped[str | None] = mapped_column(String, ForeignKey("pharmacies.id", ondelete="CASCADE"), nullable=True)
    branch_id: Mapped[str | None] = mapped_column(String, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    pharmacy: Mapped["Pharmacy"] = relationship("Pharmacy", back_populates="medicines")
    branch: Mapped["Branch"] = relationship("Branch", back_populates="medicines")
    inventory_logs: Mapped[List["InventoryLog"]] = relationship("InventoryLog", back_populates="medicine")
    sale_items: Mapped[List["SaleItem"]] = relationship("SaleItem", back_populates="medicine")


class InventoryLog(Base):
    __tablename__ = "inventory_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    medicine_id: Mapped[str] = mapped_column(String, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="SET NULL"), nullable=False)
    branch_id: Mapped[str | None] = mapped_column(String, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    change_type: Mapped[str] = mapped_column(String(50), nullable=False)
    quantity: Mapped[float] = mapped_column(Numeric(15, 4), nullable=False)
    previous_stock: Mapped[float] = mapped_column(Numeric(15, 4), default=0)
    new_stock: Mapped[float] = mapped_column(Numeric(15, 4), default=0)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    medicine: Mapped["Medicine"] = relationship("Medicine", back_populates="inventory_logs")
    user: Mapped["User"] = relationship("User")
    branch: Mapped["Branch"] = relationship("Branch", back_populates="inventory_logs")
