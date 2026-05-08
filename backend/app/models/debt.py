import uuid
from datetime import datetime, timezone, date
from typing import TYPE_CHECKING
from sqlalchemy import String, DateTime, ForeignKey, Numeric, Text, Date
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.pharmacy import Pharmacy


def utcnow():
    return datetime.now(timezone.utc)


class Debt(Base):
    __tablename__ = "debts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    pharmacy_id: Mapped[str] = mapped_column(String, ForeignKey("pharmacies.id", ondelete="CASCADE"), nullable=False)
    branch_id: Mapped[str | None] = mapped_column(String, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    customer_name: Mapped[str] = mapped_column(String(255), nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    paid_amount: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="unpaid")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    pharmacy: Mapped["Pharmacy"] = relationship("Pharmacy", back_populates="debts")
