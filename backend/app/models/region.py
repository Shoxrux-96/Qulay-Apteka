import uuid
from sqlalchemy import String, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class Region(Base):
    __tablename__ = "regions"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)

    districts: Mapped[list["District"]] = relationship("District", back_populates="region")


class District(Base):
    __tablename__ = "districts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    region_id: Mapped[str] = mapped_column(String, ForeignKey("regions.id", ondelete="CASCADE"), nullable=False)

    region: Mapped["Region"] = relationship("Region", back_populates="districts")
