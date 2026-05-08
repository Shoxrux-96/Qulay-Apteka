import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional, Any
from datetime import datetime, timezone, timedelta

from app.database import get_db
from app.models.pharmacy import Pharmacy
from app.models.tariff import TariffPlan
from app.models.payment import Payment
from app.schemas.pharmacy import PharmacyCreate, PharmacyUpdate, PharmacyResponse, SubscriptionUpdate
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/pharmacies", tags=["Pharmacies"])


@router.get("", response_model=List[PharmacyResponse])
async def list_pharmacies(
    is_active: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=1000),
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    query = select(Pharmacy)
    if is_active is not None:
        query = query.where(Pharmacy.is_active == is_active)
    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()


@router.post("", response_model=PharmacyResponse, status_code=201)
async def create_pharmacy(
    payload: PharmacyCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    pharmacy = Pharmacy(id=str(uuid.uuid4()), **payload.model_dump())
    db.add(pharmacy)
    await db.commit()
    await db.refresh(pharmacy)
    return pharmacy


@router.get("/my", response_model=PharmacyResponse)
async def get_my_pharmacy(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.pharmacy_id:
        raise HTTPException(status_code=404, detail="No pharmacy assigned")
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == current_user.pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    return pharmacy


@router.get("/subscriptions")
async def list_pharmacy_subscriptions(
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    """Returns all pharmacies with their full tariff plan data joined."""
    result = await db.execute(select(Pharmacy).order_by(Pharmacy.name))
    pharmacies = result.scalars().all()

    # Collect unique tariff_plan_ids and fetch them all in one query
    tariff_ids = list({p.tariff_plan_id for p in pharmacies if p.tariff_plan_id})
    tariff_map: dict = {}
    if tariff_ids:
        tr = await db.execute(select(TariffPlan).where(TariffPlan.id.in_(tariff_ids)))
        for t in tr.scalars().all():
            tariff_map[t.id] = t

    now = datetime.now(timezone.utc)

    def days_left(pharmacy):
        if not pharmacy.subscription_end:
            return None
        end = pharmacy.subscription_end
        if end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        return max(0, (end - now).days)

    rows = []
    for p in pharmacies:
        tariff_obj = tariff_map.get(p.tariff_plan_id) if p.tariff_plan_id else None
        rows.append({
            "id": p.id,
            "name": p.name,
            "inn": p.inn,
            "is_active": p.is_active,
            "tariff_plan_id": p.tariff_plan_id,
            "subscription_start": p.subscription_start,
            "subscription_end": p.subscription_end,
            "days_left": days_left(p),
            "tariff": {
                "id": tariff_obj.id,
                "name": tariff_obj.name,
                "price": float(tariff_obj.price),
                "duration_days": tariff_obj.duration_days,
            } if tariff_obj else None,
        })
    return rows


@router.get("/my/subscription")
async def get_my_subscription(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.pharmacy_id:
        raise HTTPException(status_code=404, detail="No pharmacy assigned")
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == current_user.pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")

    tariff = None
    if pharmacy.tariff_plan_id:
        tr = await db.execute(select(TariffPlan).where(TariffPlan.id == pharmacy.tariff_plan_id))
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

    now = datetime.now(timezone.utc)
    days_left = None
    if pharmacy.subscription_end:
        end = pharmacy.subscription_end
        if end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        days_left = max(0, (end - now).days)

    return {
        "pharmacy": {
            "id": pharmacy.id,
            "name": pharmacy.name,
            "address": pharmacy.address,
            "phone": pharmacy.phone,
            "payment_code": getattr(pharmacy, "payment_code", None),
            "tariff_plan_id": pharmacy.tariff_plan_id,
            "subscription_start": pharmacy.subscription_start,
            "subscription_end": pharmacy.subscription_end,
            "is_active": pharmacy.is_active,
        },
        "tariff": tariff,
        "days_left": days_left,
        "subscription_active": days_left is not None and days_left > 0,
    }


@router.get("/my/payments")
async def get_my_payments(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.pharmacy_id:
        raise HTTPException(status_code=404, detail="No pharmacy assigned")
    result = await db.execute(
        select(Payment)
        .where(Payment.pharmacy_id == current_user.pharmacy_id)
        .order_by(Payment.created_at.desc())
    )
    payments = result.scalars().all()
    return [
        {
            "id": p.id,
            "amount": float(p.amount),
            "payment_method": getattr(p, "payment_method", None),
            "payment_provider": getattr(p, "payment_provider", None),
            "status": p.status,
            "period_start": getattr(p, "period_start", None),
            "period_end": getattr(p, "period_end", None),
            "created_at": p.created_at,
        }
        for p in payments
    ]


@router.get("/{pharmacy_id}", response_model=PharmacyResponse)
async def get_pharmacy(
    pharmacy_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    return pharmacy


@router.patch("/{pharmacy_id}", response_model=PharmacyResponse)
async def update_pharmacy(
    pharmacy_id: str,
    payload: PharmacyUpdate,
    current_user: User = Depends(require_role("admin", "owner")),
    db: AsyncSession = Depends(get_db),
):
    from app.models.user import UserRole as _UserRole
    role_res = await db.execute(select(_UserRole).where(_UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    if role_row and role_row.role == "admin":
        if current_user.pharmacy_id != pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(pharmacy, field, value)
    db.add(pharmacy)
    await db.commit()
    await db.refresh(pharmacy)
    return pharmacy


@router.post("/{pharmacy_id}/subscription")
async def update_subscription(
    pharmacy_id: str,
    payload: SubscriptionUpdate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    pharmacy.tariff_plan_id = payload.tariff_plan_id
    pharmacy.subscription_start = payload.subscription_start
    pharmacy.subscription_end = payload.subscription_end
    pharmacy.is_active = True
    db.add(pharmacy)
    await db.commit()
    return {"message": "Subscription updated", "subscription_end": payload.subscription_end}


@router.get("/{pharmacy_id}/subscription/status")
async def subscription_status(
    pharmacy_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    now = datetime.now(timezone.utc)
    is_active = (
        pharmacy.subscription_end is not None
        and pharmacy.subscription_end.replace(tzinfo=timezone.utc) > now
    )
    days_left = None
    if pharmacy.subscription_end:
        end = pharmacy.subscription_end.replace(tzinfo=timezone.utc)
        days_left = max(0, (end - now).days)
    return {
        "is_active": is_active,
        "subscription_start": pharmacy.subscription_start,
        "subscription_end": pharmacy.subscription_end,
        "days_left": days_left,
        "tariff_plan_id": pharmacy.tariff_plan_id,
    }


@router.delete("/{pharmacy_id}")
async def delete_pharmacy(
    pharmacy_id: str,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
    pharmacy = result.scalar_one_or_none()
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Pharmacy not found")
    await db.delete(pharmacy)
    await db.commit()
    return {"message": "Pharmacy deleted"}
