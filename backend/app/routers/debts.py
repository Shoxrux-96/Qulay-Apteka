import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from app.database import get_db
from app.models.debt import Debt
from app.schemas.debt import DebtCreate, DebtUpdate, DebtResponse, DebtPayment
from app.core.deps import get_current_user
from app.models.user import User, UserRole

router = APIRouter(prefix="/debts", tags=["Debts"])


async def _get_role(user_id: str, db: AsyncSession) -> Optional[str]:
    res = await db.execute(select(UserRole).where(UserRole.user_id == user_id))
    row = res.scalar_one_or_none()
    return row.role if row else None


def _is_privileged(role: Optional[str]) -> bool:
    return role in ("owner", "admin")


@router.get("", response_model=List[DebtResponse])
async def list_debts(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=10000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from sqlalchemy import or_

    role = await _get_role(current_user.id, db)
    query = select(Debt)

    if _is_privileged(role):
        # owner/admin: o'z dorixonasi bo'yicha ko'radi (yoki pharmacy_id filter bilan)
        pid = pharmacy_id or current_user.pharmacy_id
        if pid:
            query = query.where(Debt.pharmacy_id == pid)
        if branch_id:
            query = query.where(Debt.branch_id == branch_id)
    elif current_user.branch_id:
        query = query.where(
            or_(
                Debt.branch_id == current_user.branch_id,
                (Debt.branch_id.is_(None) & (Debt.pharmacy_id == current_user.pharmacy_id))
            )
        )
    else:
        pid = pharmacy_id or current_user.pharmacy_id
        if pid:
            query = query.where(Debt.pharmacy_id == pid)
        if branch_id:
            query = query.where(Debt.branch_id == branch_id)

    if status:
        query = query.where(Debt.status == status)
    query = query.order_by(Debt.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()


@router.post("", response_model=DebtResponse, status_code=201)
async def create_debt(
    payload: DebtCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role = await _get_role(current_user.id, db)
    data = payload.model_dump()
    if role == "owner":
        if not data.get("pharmacy_id"):
            raise HTTPException(status_code=400, detail="pharmacy_id is required")
    else:
        data["pharmacy_id"] = current_user.pharmacy_id
        if not data["pharmacy_id"]:
            raise HTTPException(status_code=400, detail="No pharmacy assigned to user")
        if not data.get("branch_id") and current_user.branch_id:
            data["branch_id"] = current_user.branch_id
    debt = Debt(id=str(uuid.uuid4()), paid_amount=0, status="unpaid", **data)
    db.add(debt)
    await db.commit()
    await db.refresh(debt)
    return debt


async def _assert_debt_access(debt: Debt, current_user: User, role: Optional[str]) -> None:
    if _is_privileged(role):
        return
    if current_user.branch_id:
        if not (debt.branch_id == current_user.branch_id or
                (debt.branch_id is None and debt.pharmacy_id == current_user.pharmacy_id)):
            raise HTTPException(status_code=403, detail="Not enough permissions")
    else:
        if debt.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")


@router.get("/{debt_id}", response_model=DebtResponse)
async def get_debt(
    debt_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role = await _get_role(current_user.id, db)
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(status_code=404, detail="Debt not found")
    await _assert_debt_access(debt, current_user, role)
    return debt


@router.patch("/{debt_id}", response_model=DebtResponse)
async def update_debt(
    debt_id: str,
    payload: DebtUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role = await _get_role(current_user.id, db)
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(status_code=404, detail="Debt not found")
    await _assert_debt_access(debt, current_user, role)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(debt, field, value)
    db.add(debt)
    await db.commit()
    await db.refresh(debt)
    return debt


@router.post("/{debt_id}/pay", response_model=DebtResponse)
async def make_payment(
    debt_id: str,
    payload: DebtPayment,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role = await _get_role(current_user.id, db)
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(status_code=404, detail="Debt not found")
    await _assert_debt_access(debt, current_user, role)
    if debt.status == "paid":
        raise HTTPException(status_code=400, detail="Debt already paid")
    debt.paid_amount = float(debt.paid_amount) + payload.paid_amount
    remaining = float(debt.amount) - float(debt.paid_amount)
    if remaining <= 0:
        debt.status = "paid"
        debt.paid_amount = float(debt.amount)
    elif float(debt.paid_amount) > 0:
        debt.status = "partial"
    db.add(debt)
    await db.commit()
    await db.refresh(debt)
    return debt


@router.delete("/{debt_id}")
async def delete_debt(
    debt_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role = await _get_role(current_user.id, db)
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(status_code=404, detail="Debt not found")
    await _assert_debt_access(debt, current_user, role)
    await db.delete(debt)
    await db.commit()
    return {"message": "Debt deleted"}
