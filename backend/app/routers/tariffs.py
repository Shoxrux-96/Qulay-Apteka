import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from app.database import get_db
from app.models.tariff import TariffPlan
from app.schemas.tariff import TariffPlanCreate, TariffPlanUpdate, TariffPlanResponse
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/tariffs", tags=["Tariff Plans"])


@router.get("", response_model=List[TariffPlanResponse])
async def list_tariffs(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TariffPlan).where(TariffPlan.is_active == True))
    return result.scalars().all()


@router.get("/all", response_model=List[TariffPlanResponse])
async def list_all_tariffs(
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TariffPlan))
    return result.scalars().all()


@router.post("", response_model=TariffPlanResponse, status_code=201)
async def create_tariff(
    payload: TariffPlanCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    tariff = TariffPlan(id=str(uuid.uuid4()), **payload.model_dump())
    db.add(tariff)
    await db.commit()
    await db.refresh(tariff)
    return tariff


@router.get("/{tariff_id}", response_model=TariffPlanResponse)
async def get_tariff(tariff_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TariffPlan).where(TariffPlan.id == tariff_id))
    tariff = result.scalar_one_or_none()
    if not tariff:
        raise HTTPException(status_code=404, detail="Tariff plan not found")
    return tariff


@router.patch("/{tariff_id}", response_model=TariffPlanResponse)
async def update_tariff(
    tariff_id: str,
    payload: TariffPlanUpdate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TariffPlan).where(TariffPlan.id == tariff_id))
    tariff = result.scalar_one_or_none()
    if not tariff:
        raise HTTPException(status_code=404, detail="Tariff plan not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(tariff, field, value)
    db.add(tariff)
    await db.commit()
    await db.refresh(tariff)
    return tariff


@router.delete("/{tariff_id}")
async def delete_tariff(
    tariff_id: str,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(TariffPlan).where(TariffPlan.id == tariff_id))
    tariff = result.scalar_one_or_none()
    if not tariff:
        raise HTTPException(status_code=404, detail="Tariff plan not found")
    await db.delete(tariff)
    await db.commit()
    return {"message": "Tariff plan deleted"}
