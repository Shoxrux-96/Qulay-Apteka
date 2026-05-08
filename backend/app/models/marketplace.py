import uuid
from datetime import datetime, timezone, date
from typing import TYPE_CHECKING, List
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Integer, Numeric, Text, Date
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.factory import Factory
    from app.models.user import User
    from app.models.order import OrderItem


def utcnow():
    return datetime.now(timezone.utc)


class MarketplaceProduct(Base):
    __tablename__ = "marketplace_products"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    generic_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    inn: Mapped[str | None] = mapped_column(String(100), nullable=True)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    manufacturer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    manufacturer_country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit: Mapped[str] = mapped_column(String(50), default="dona")
    price: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    discount_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0)
    min_order_quantity: Mapped[int] = mapped_column(Integer, default=1)
    stock_available: Mapped[int] = mapped_column(Integer, default=0)
    batch_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    expire_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    storage_temperature: Mapped[str | None] = mapped_column(String(100), nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    factory_id: Mapped[str | None] = mapped_column(String, ForeignKey("factories.id", ondelete="SET NULL"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    factory: Mapped["Factory"] = relationship("Factory", back_populates="marketplace_products")
    order_items: Mapped[List["OrderItem"]] = relationship("OrderItem", back_populates="product")
    factory_inventory_logs: Mapped[List["FactoryInventoryLog"]] = relationship("FactoryInventoryLog", back_populates="product")


class FactoryInventoryLog(Base):
    __tablename__ = "factory_inventory_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    factory_id: Mapped[str] = mapped_column(String, ForeignKey("factories.id", ondelete="CASCADE"), nullable=False)
    product_id: Mapped[str] = mapped_column(String, ForeignKey("marketplace_products.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="SET NULL"), nullable=False)
    change_type: Mapped[str] = mapped_column(String(50), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    previous_stock: Mapped[int] = mapped_column(Integer, default=0)
    new_stock: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    factory: Mapped["Factory"] = relationship("Factory", back_populates="inventory_logs")
    product: Mapped["MarketplaceProduct"] = relationship("MarketplaceProduct", back_populates="factory_inventory_logs")
    user: Mapped["User"] = relationship("User")
