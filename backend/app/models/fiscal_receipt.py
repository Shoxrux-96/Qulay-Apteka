import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Numeric, DateTime, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class FiscalReceipt(Base):
    __tablename__ = "fiscal_receipts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    receipt_number: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    sale_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    pharmacy_id: Mapped[str | None] = mapped_column(String, nullable=True)
    branch_id: Mapped[str | None] = mapped_column(String, nullable=True)
    pharmacy_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    pharmacy_inn: Mapped[str | None] = mapped_column(String(50), nullable=True)   # STIR
    pharmacy_address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cashier_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    customer_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    payment_method: Mapped[str | None] = mapped_column(String(20), nullable=True)
    total_amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    items_json: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON string
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
