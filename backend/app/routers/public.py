"""Public endpoints — no authentication required."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from typing import Optional

from app.database import get_db
from app.models.medicine import Medicine
from app.models.pharmacy import Pharmacy

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/medicines")
async def public_search_medicines(
    search: str = Query(..., min_length=2, description="Dori nomi yoki umumiy nomi"),
    region_name: Optional[str] = Query(None, description="Viloyat nomi"),
    district_name: Optional[str] = Query(None, description="Tuman nomi"),
    limit: int = Query(100, le=200),
    db: AsyncSession = Depends(get_db),
):
    """
    Barcha dorixonalar omboridan dori qidirish.
    Foydalanuvchidan ro'yxatdan o'tish talab qilinmaydi.
    """
    stmt = (
        select(
            Medicine.id,
            Medicine.name,
            Medicine.generic_name,
            Medicine.price,
            Medicine.stock_quantity,
            Medicine.unit,
            Medicine.category,
            Medicine.manufacturer,
            Medicine.description,
            Medicine.expire_date,
            Medicine.barcode,
            Medicine.storage_temperature,
            Medicine.requires_prescription,
            Pharmacy.name.label("pharmacy_name"),
            Pharmacy.address.label("pharmacy_address"),
            Pharmacy.phone.label("pharmacy_phone"),
            Pharmacy.latitude.label("pharmacy_latitude"),
            Pharmacy.longitude.label("pharmacy_longitude"),
            Pharmacy.inn.label("pharmacy_inn"),
            Pharmacy.region_name.label("pharmacy_region"),
            Pharmacy.district_name.label("pharmacy_district"),
        )
        .join(Pharmacy, Medicine.pharmacy_id == Pharmacy.id)
        .where(
            Medicine.is_active == True,
            Medicine.stock_quantity > 0,
            Pharmacy.is_active == True,
            Pharmacy.is_blocked == False,
            or_(
                func.lower(Medicine.name).contains(func.lower(search)),
                func.lower(Medicine.generic_name).contains(func.lower(search)),
            ),
        )
    )

    if region_name:
        stmt = stmt.where(
            func.lower(Pharmacy.region_name).contains(func.lower(region_name))
        )

    if district_name:
        stmt = stmt.where(
            func.lower(Pharmacy.district_name).contains(func.lower(district_name))
        )

    stmt = stmt.order_by(Medicine.name).limit(limit)

    rows = (await db.execute(stmt)).all()

    return [
        {
            "id": r.id,
            "name": r.name,
            "generic_name": r.generic_name,
            "price": float(r.price),
            "stock_quantity": float(r.stock_quantity),
            "unit": r.unit,
            "category": r.category,
            "manufacturer": r.manufacturer,
            "description": r.description,
            "expire_date": r.expire_date.isoformat() if r.expire_date else None,
            "barcode": r.barcode,
            "storage_temperature": r.storage_temperature,
            "requires_prescription": r.requires_prescription,
            "pharmacy_name": r.pharmacy_name,
            "pharmacy_address": r.pharmacy_address,
            "pharmacy_phone": r.pharmacy_phone,
            "pharmacy_latitude": r.pharmacy_latitude,
            "pharmacy_longitude": r.pharmacy_longitude,
            "pharmacy_inn": r.pharmacy_inn,
            "pharmacy_region": r.pharmacy_region,
            "pharmacy_district": r.pharmacy_district,
        }
        for r in rows
    ]


@router.get("/stats")
async def public_stats(db: AsyncSession = Depends(get_db)):
    """Umumiy statistika — sahifa uchun."""
    pharmacy_count = (await db.execute(
        select(func.count(Pharmacy.id)).where(
            Pharmacy.is_active == True,
            Pharmacy.is_blocked == False,
        )
    )).scalar_one()

    medicine_count = (await db.execute(
        select(func.count(Medicine.id)).where(
            Medicine.is_active == True,
            Medicine.stock_quantity > 0,
        )
    )).scalar_one()

    return {
        "pharmacy_count": pharmacy_count,
        "medicine_count": medicine_count,
    }
