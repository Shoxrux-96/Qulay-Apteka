import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from app.database import get_db
from app.models.payment import Payment
from app.models.pharmacy import Pharmacy
from app.models.factory import Factory
from app.models.tariff import TariffPlan
from app.schemas.payment import PaymentCreate, PaymentUpdate, PaymentResponse
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/payments", tags=["Payments"])


async def _enrich_payment(payment: Payment, db: AsyncSession) -> dict:
    """Attach pharmacy/factory name and tariff info to a payment dict."""
    data = {
        "id": payment.id,
        "pharmacy_id": payment.pharmacy_id,
        "factory_id": payment.factory_id,
        "amount": float(payment.amount),
        "payment_method": payment.payment_method,
        "payment_provider": payment.payment_provider,
        "transaction_id": payment.transaction_id,
        "status": payment.status,
        "period_start": payment.period_start,
        "period_end": payment.period_end,
        "notes": payment.notes,
        "created_at": payment.created_at,
        # enriched
        "entity_name": None,
        "entity_type": None,
        "tariff_name": None,
        "inn": None,
    }

    if payment.pharmacy_id:
        ph = await db.get(Pharmacy, payment.pharmacy_id)
        if ph:
            data["entity_name"] = ph.name
            data["entity_type"] = "pharmacy"
            data["inn"] = ph.inn
            if ph.tariff_plan_id:
                t = await db.get(TariffPlan, ph.tariff_plan_id)
                if t:
                    data["tariff_name"] = t.name

    elif payment.factory_id:
        fc = await db.get(Factory, payment.factory_id)
        if fc:
            data["entity_name"] = fc.name
            data["entity_type"] = "factory"
            data["inn"] = fc.inn
            if fc.tariff_plan_id:
                t = await db.get(TariffPlan, fc.tariff_plan_id)
                if t:
                    data["tariff_name"] = t.name

    return data


@router.get("")
async def list_payments(
    pharmacy_id: Optional[str] = None,
    factory_id: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=1000),
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    query = select(Payment)
    if pharmacy_id:
        query = query.where(Payment.pharmacy_id == pharmacy_id)
    if factory_id:
        query = query.where(Payment.factory_id == factory_id)
    if status:
        query = query.where(Payment.status == status)
    query = query.order_by(Payment.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    payments = result.scalars().all()
    return [await _enrich_payment(p, db) for p in payments]


@router.post("", status_code=201)
async def create_payment(
    payload: PaymentCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    if not payload.pharmacy_id and not payload.factory_id:
        raise HTTPException(status_code=400, detail="pharmacy_id yoki factory_id kerak")

    payment = Payment(
        id=str(uuid.uuid4()),
        status="completed",
        **payload.model_dump(),
    )
    db.add(payment)

    # Update pharmacy subscription if period provided
    if payload.pharmacy_id and payload.period_start and payload.period_end:
        pharmacy = await db.get(Pharmacy, payload.pharmacy_id)
        if pharmacy:
            pharmacy.subscription_start = payload.period_start
            pharmacy.subscription_end = payload.period_end
            pharmacy.is_active = True
            pharmacy.is_blocked = False
            db.add(pharmacy)

    # Update factory subscription if period provided
    if payload.factory_id and payload.period_start and payload.period_end:
        factory = await db.get(Factory, payload.factory_id)
        if factory:
            factory.subscription_end = payload.period_end
            factory.is_active = True
            factory.is_blocked = False
            db.add(factory)

    await db.commit()
    await db.refresh(payment)
    return await _enrich_payment(payment, db)


@router.get("/pharmacy/{pharmacy_id}", response_model=List[PaymentResponse])
async def get_pharmacy_payments(
    pharmacy_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Payment)
        .where(Payment.pharmacy_id == pharmacy_id)
        .order_by(Payment.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{payment_id}")
async def get_payment(
    payment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Payment).where(Payment.id == payment_id))
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    return await _enrich_payment(payment, db)


@router.delete("/{payment_id}", status_code=204)
async def delete_payment(
    payment_id: str,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Payment).where(Payment.id == payment_id))
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    await db.delete(payment)
    await db.commit()
