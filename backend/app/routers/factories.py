import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from datetime import datetime, timezone

from app.database import get_db
from app.models.factory import Factory
from app.models.tariff import TariffPlan
from app.models.payment import Payment
from app.models.region import Region, District
from app.schemas.factory import FactoryCreate, FactoryUpdate, FactoryResponse
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/factories", tags=["Factories"])


async def _enrich(factory: Factory, db: AsyncSession) -> dict:
    data = {c.key: getattr(factory, c.key) for c in factory.__table__.columns}
    data["tariff_name"] = None
    data["region_name"] = None
    data["district_name"] = None

    if factory.tariff_plan_id:
        t = await db.get(TariffPlan, factory.tariff_plan_id)
        if t:
            data["tariff_name"] = t.name

    # Prefer direct text fields; fall back to FK lookup
    if factory.region_name:
        data["region_name"] = factory.region_name
    elif factory.region_id:
        r = await db.get(Region, factory.region_id)
        if r:
            data["region_name"] = r.name

    if factory.district_name:
        data["district_name"] = factory.district_name
    elif factory.district_id:
        d = await db.get(District, factory.district_id)
        if d:
            data["district_name"] = d.name

    return data


@router.get("")
async def list_factories(
    type: Optional[str] = None,
    is_active: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Factory)
    if type:
        query = query.where(Factory.type == type)
    if is_active is not None:
        query = query.where(Factory.is_active == is_active)
    result = await db.execute(query.offset(skip).limit(limit))
    factories = result.scalars().all()
    return [await _enrich(f, db) for f in factories]


@router.post("", response_model=FactoryResponse, status_code=201)
async def create_factory(
    payload: FactoryCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    factory = Factory(id=str(uuid.uuid4()), **payload.model_dump())
    db.add(factory)
    await db.commit()
    await db.refresh(factory)
    return factory


@router.get("/my/subscription")
async def get_my_factory_subscription(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Zavod egasining joriy tarif rejasi va obuna holati."""
    if not current_user.factory_id:
        raise HTTPException(status_code=404, detail="No factory assigned")
    result = await db.execute(select(Factory).where(Factory.id == current_user.factory_id))
    factory = result.scalar_one_or_none()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")

    tariff = None
    if factory.tariff_plan_id:
        tr = await db.execute(select(TariffPlan).where(TariffPlan.id == factory.tariff_plan_id))
        tariff_obj = tr.scalar_one_or_none()
        if tariff_obj:
            tariff = {
                "id": tariff_obj.id,
                "name": tariff_obj.name,
                "description": tariff_obj.description,
                "price": float(tariff_obj.price),
                "duration_days": tariff_obj.duration_days,
                "max_branches": tariff_obj.max_branches,
                "max_users": tariff_obj.max_users,
                "features": tariff_obj.features,
                "is_active": tariff_obj.is_active,
            }

    # Determine subscription end from last completed payment
    pay_res = await db.execute(
        select(Payment)
        .where(Payment.factory_id == factory.id, Payment.status == "completed")
        .order_by(Payment.period_end.desc())
        .limit(1)
    )
    last_payment = pay_res.scalar_one_or_none()

    now = datetime.now(timezone.utc)
    subscription_end = None
    subscription_start = None
    days_left = None

    if last_payment and last_payment.period_end:
        subscription_end = last_payment.period_end
        subscription_start = last_payment.period_start
        end = subscription_end
        if end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        days_left = max(0, (end - now).days)

    return {
        "factory": {
            "id": factory.id,
            "name": factory.name,
            "inn": factory.inn,
            "phone": factory.phone,
            "address": factory.address,
            "tariff_plan_id": factory.tariff_plan_id,
            "subscription_start": subscription_start,
            "subscription_end": subscription_end,
            "is_active": factory.is_active,
        },
        "tariff": tariff,
        "days_left": days_left,
        "subscription_active": days_left is not None and days_left > 0,
    }


@router.get("/my/payments")
async def get_my_factory_payments(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Zavod obuna to'lovlari tarixi."""
    if not current_user.factory_id:
        raise HTTPException(status_code=404, detail="No factory assigned")
    result = await db.execute(
        select(Payment)
        .where(Payment.factory_id == current_user.factory_id)
        .order_by(Payment.created_at.desc())
    )
    payments = result.scalars().all()
    return [
        {
            "id": p.id,
            "amount": float(p.amount),
            "payment_method": p.payment_method,
            "payment_provider": p.payment_provider,
            "transaction_id": p.transaction_id,
            "status": p.status,
            "period_start": p.period_start,
            "period_end": p.period_end,
            "notes": p.notes,
            "created_at": p.created_at,
        }
        for p in payments
    ]


@router.get("/my", response_model=FactoryResponse)
async def get_my_factory(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.factory_id:
        raise HTTPException(status_code=404, detail="No factory assigned")
    result = await db.execute(select(Factory).where(Factory.id == current_user.factory_id))
    factory = result.scalar_one_or_none()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    return factory


@router.get("/{factory_id}", response_model=FactoryResponse)
async def get_factory(
    factory_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Factory).where(Factory.id == factory_id))
    factory = result.scalar_one_or_none()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    return factory


@router.patch("/{factory_id}", response_model=FactoryResponse)
async def update_factory(
    factory_id: str,
    payload: FactoryUpdate,
    current_user: User = Depends(require_role("owner", "factory_owner")),
    db: AsyncSession = Depends(get_db),
):
    from app.models.user import UserRole as _UserRole
    role_res = await db.execute(select(_UserRole).where(_UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    if role_row and role_row.role == "factory_owner":
        if current_user.factory_id != factory_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
    result = await db.execute(select(Factory).where(Factory.id == factory_id))
    factory = result.scalar_one_or_none()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(factory, field, value)
    db.add(factory)
    await db.commit()
    await db.refresh(factory)
    return factory


@router.delete("/{factory_id}")
async def delete_factory(
    factory_id: str,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Factory).where(Factory.id == factory_id))
    factory = result.scalar_one_or_none()
    if not factory:
        raise HTTPException(status_code=404, detail="Factory not found")
    await db.delete(factory)
    await db.commit()
    return {"message": "Factory deleted"}
