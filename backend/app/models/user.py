import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

if TYPE_CHECKING:
    from app.models.pharmacy import Pharmacy
    from app.models.factory import Factory
    from app.models.branch import Branch


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    pharmacy_id: Mapped[str | None] = mapped_column(String, ForeignKey("pharmacies.id", ondelete="SET NULL"), nullable=True)
    branch_id: Mapped[str | None] = mapped_column(String, ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    factory_id: Mapped[str | None] = mapped_column(String, ForeignKey("factories.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    role: Mapped["UserRole"] = relationship("UserRole", back_populates="user", uselist=False, cascade="all, delete-orphan")
    pharmacy: Mapped["Pharmacy"] = relationship("Pharmacy", foreign_keys=[pharmacy_id], back_populates="staff")
    branch: Mapped["Branch"] = relationship("Branch", foreign_keys=[branch_id], back_populates="staff")
    factory: Mapped["Factory"] = relationship("Factory", foreign_keys=[factory_id], back_populates="staff")


class UserRole(Base):
    __tablename__ = "user_roles"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    role: Mapped[str] = mapped_column(
        SAEnum("admin", "pharmacist", "owner", "factory_owner", "distributor", "customer", name="app_role"),
        nullable=False,
        default="pharmacist",
    )

    user: Mapped["User"] = relationship("User", back_populates="role")
