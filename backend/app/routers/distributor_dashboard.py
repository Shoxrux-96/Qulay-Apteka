from datetime import date
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select

from app.database import get_db
from app.core.deps import get_current_user
from app.models.debt import Debt
from app.models.medicine import Medicine
from app.models.pharmacy import Pharmacy
from app.schemas.dashboard_distributor import DistributorDashboard

router = APIRouter(prefix="/dashboard/distributor", tags=["Distributor Dashboard"])


@router.get("/", response_model=DistributorDashboard)
async def distributor_dashboard(
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Ensure only distributors access this endpoint
    from app.models.user import UserRole

    role_res = await db.execute(
        select(UserRole).where(UserRole.user_id == current_user.id)
    )
    user_role = role_res.scalar_one_or_none()
    if not user_role or user_role.role != "distributor":
        from fastapi import HTTPException, status

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions"
        )

    # We assume distributor is tied to a pharmacy; show data for that pharmacy only
    ph_id = current_user.pharmacy_id
    if not ph_id:
        return DistributorDashboard(
            total_debts=0.0,
            unpaid_debts=0,
            total_medicines=0,
            low_stock_medicines=0,
            upcoming_due_debts=0,
        )

    # Total debts for this pharmacy
    total_debts_res = await db.execute(
        select(func.sum(Debt.amount)).where(Debt.pharmacy_id == ph_id)
    )
    total_debts = total_debts_res.scalar() or 0.0

    # Unpaid or not fully paid debts for this pharmacy
    unpaid_count_res = await db.execute(
        select(func.count(Debt.id)).where(
            Debt.pharmacy_id == ph_id,
            Debt.status != "paid",
        )
    )
    unpaid_debts = unpaid_count_res.scalar() or 0

    # Medicines for this pharmacy
    meds_res = await db.execute(
        select(func.count(Medicine.id)).where(Medicine.pharmacy_id == ph_id)
    )
    total_medicines = meds_res.scalar() or 0

    # Low stock medicines for this pharmacy
    low_stock_res = await db.execute(
        select(func.count(Medicine.id)).where(
            Medicine.pharmacy_id == ph_id,
            Medicine.stock_quantity <= Medicine.min_stock_level,
        )
    )
    low_stock_medicines = low_stock_res.scalar() or 0

    # Upcoming due debts for this pharmacy (within the upcoming 7 days)
    today = date.today()
    next7 = date.today()
    next7 = today
    due_res = await db.execute(
        select(func.count(Debt.id)).where(
            Debt.pharmacy_id == ph_id,
            Debt.due_date != None,
            Debt.status != "paid",
            Debt.due_date >= today,
        )
    )
    upcoming_due_debts = due_res.scalar() or 0

    return DistributorDashboard(
        total_debts=float(total_debts),
        unpaid_debts=int(unpaid_debts),
        total_medicines=int(total_medicines),
        low_stock_medicines=int(low_stock_medicines),
        upcoming_due_debts=int(upcoming_due_debts),
    )
