import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, List
from sqlalchemy import String, DateTime, ForeignKey, Integer, Numeric, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.pharmacy import Pharmacy
    from app.models.branch import Branch
    from app.models.user import User
    from app.models.medicine import Medicine


def utcnow():
    return datetime.now(timezone.utc)


class Sale(Base):
    __tablename__ = "sales"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    sale_number: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    pharmacy_id: Mapped[str | None] = mapped_column(String, ForeignKey("pharmacies.id", ondelete="SET NULL"), nullable=True)
    branch_id: Mapped[str | None] = mapped_column(String, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="SET NULL"), nullable=False)
    customer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    total_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    discount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    payment_method: Mapped[str | None] = mapped_column(String(50), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="completed")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    pharmacy: Mapped["Pharmacy"] = relationship("Pharmacy", back_populates="sales")
    branch: Mapped["Branch"] = relationship("Branch", back_populates="sales")
    user: Mapped["User"] = relationship("User")
    items: Mapped[List["SaleItem"]] = relationship("SaleItem", back_populates="sale", cascade="all, delete-orphan")


class SaleItem(Base):
    __tablename__ = "sale_items"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    sale_id: Mapped[str] = mapped_column(String, ForeignKey("sales.id", ondelete="CASCADE"), nullable=False)
    medicine_id: Mapped[str] = mapped_column(String, ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    sell_unit: Mapped[str | None] = mapped_column(String(50), nullable=True)
    unit_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    unit_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    cost_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    total_price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    sale: Mapped["Sale"] = relationship("Sale", back_populates="items")
    medicine: Mapped["Medicine"] = relationship("Medicine", back_populates="sale_items")
