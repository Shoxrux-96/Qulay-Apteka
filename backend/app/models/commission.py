import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING
from sqlalchemy import String, DateTime, Numeric, Integer, ForeignKey, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.order import Order
    from app.models.factory import Factory


def utcnow():
    return datetime.now(timezone.utc)


class MarketplaceSettings(Base):
    """Global marketplace sozlamalari — faqat 1 ta qator bo'ladi (id=1)."""
    __tablename__ = "marketplace_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    commission_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=1.00)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    updated_by: Mapped[str | None] = mapped_column(String, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class CommissionRecord(Base):
    """Har bir confirmed buyurtmadan olingan komissiya yozuvi."""
    __tablename__ = "commission_records"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id: Mapped[str] = mapped_column(String, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    order_number: Mapped[str] = mapped_column(String(50), nullable=False)
    factory_id: Mapped[str | None] = mapped_column(String, ForeignKey("factories.id", ondelete="SET NULL"), nullable=True, index=True)
    order_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    commission_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0)
    commission_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    order: Mapped["Order"] = relationship("Order")
    factory: Mapped["Factory"] = relationship("Factory")
