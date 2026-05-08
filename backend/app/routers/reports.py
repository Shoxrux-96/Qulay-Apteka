from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, cast, Date, String, case
from typing import Optional
from datetime import date, datetime, timezone, timedelta

from app.database import get_db
from app.models.sale import Sale, SaleItem
from app.models.medicine import Medicine, InventoryLog
from app.models.order import Order, OrderItem
from app.models.payment import Payment
from app.models.debt import Debt
from app.models.pharmacy import Pharmacy
from app.models.factory import Factory
from app.models.marketplace import MarketplaceProduct
from app.models.commission import CommissionRecord, MarketplaceSettings
from app.core.deps import get_current_user, require_role, get_tenant_db_for_current_user
from app.models.user import User, UserRole

router = APIRouter(prefix="/reports", tags=["Reports"])


async def _get_role_name(user_id: str, db: AsyncSession) -> Optional[str]:
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == user_id))
    role_row = role_res.scalar_one_or_none()
    return role_row.role if role_row else None


def _resolve_scope(
    current_user: User,
    role_name: Optional[str],
    pharmacy_id: Optional[str],
    branch_id: Optional[str],
) -> tuple[Optional[str], Optional[str]]:
    if role_name == "owner":
        return pharmacy_id, branch_id

    if role_name == "admin":
        pid = pharmacy_id or current_user.pharmacy_id
        if current_user.pharmacy_id and pharmacy_id and pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        return pid, branch_id

    pid = pharmacy_id or current_user.pharmacy_id
    bid = branch_id or current_user.branch_id

    if current_user.pharmacy_id and pid and pid != current_user.pharmacy_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if current_user.branch_id and bid and bid != current_user.branch_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    return pid, bid


@router.get("/sales/chart")
async def sales_chart(
    period: str = Query("monthly"),
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Kunlik / oylik / yillik sotuv daromadi va sof foydasi.
    Sof foyda = daromad - (sotilgan dona * dori tannarxi).
    """
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    if not pid:
        raise HTTPException(status_code=400, detail="pharmacy_id is required")
    today = date.today()

    # Bazaviy filtrlar
    def make_filters(extra: list | None = None) -> list:
        f = [Sale.status == "completed"]
        if pid:
            f.append(Sale.pharmacy_id == pid)
        if bid:
            f.append(Sale.branch_id == bid)
        if extra:
            f.extend(extra)
        return f

    # cast(created_at, Date) — timezone muammosini bartaraf etadi
    sale_date = cast(Sale.created_at, Date)

    # ── Chart ma'lumotlari ──────────────────────────────────
    # group_key_expr: SQL da guruhlash kaliti (string)
    # label_fn: Python da odamga qulay label
    if period == "daily":
        date_from     = today - timedelta(days=29)
        group_key_expr = cast(sale_date, String)           # "2026-04-13"
        def label_fn(k: str) -> str:
            return datetime.strptime(k, "%Y-%m-%d").strftime("%d %b")
    elif period == "yearly":
        date_from     = date(today.year - 4, 1, 1)
        group_key_expr = func.to_char(Sale.created_at, "YYYY")  # "2026"
        def label_fn(k: str) -> str:                             # noqa: F811
            return k
    else:  # monthly
        date_from     = date(today.year - 1, today.month, 1)
        group_key_expr = func.to_char(sale_date, "YYYY-MM")     # "2026-04"
        def label_fn(k: str) -> str:                             # noqa: F811
            return datetime.strptime(k, "%Y-%m").strftime("%b %Y")

    time_f = sale_date >= date_from

    # Daromad per period
    rev_q = (
        select(
            group_key_expr.label("gkey"),
            func.sum(Sale.total_amount).label("revenue"),
            func.count(Sale.id).label("cnt"),
        )
        .where(and_(*make_filters([time_f])))
        .group_by(group_key_expr)
        .order_by(group_key_expr)
    )
    rev_rows = (await db.execute(rev_q)).all()

    # Xarajat per period — cost_price sell unitga moslashtirilgan
    def _chart_cost_expr():
        uq = func.coalesce(SaleItem.unit_quantity, 1)
        fallback = case(
            (and_(SaleItem.sell_unit != Medicine.unit, uq > 1), Medicine.cost_price / uq),
            else_=Medicine.cost_price,
        )
        return SaleItem.quantity * func.coalesce(func.nullif(SaleItem.cost_price, 0), fallback)

    cost_q = (
        select(
            group_key_expr.label("gkey"),
            func.coalesce(func.sum(_chart_cost_expr()), 0).label("cost"),
        )
        .select_from(Sale)
        .join(SaleItem, Sale.id == SaleItem.sale_id)
        .join(Medicine, SaleItem.medicine_id == Medicine.id)
        .where(and_(*make_filters([time_f])))
        .group_by(group_key_expr)
    )
    cost_map = {r.gkey: float(r.cost) for r in (await db.execute(cost_q)).all()}

    chart_data = []
    for row in rev_rows:
        revenue = float(row.revenue or 0)
        cost    = cost_map.get(row.gkey, 0.0)
        chart_data.append({
            "label":       label_fn(str(row.gkey)),
            "revenue":     round(revenue),
            "cost":        round(cost),
            "profit":      round(revenue - cost),
            "sales_count": row.cnt,
        })

    # ── KPI (bugun / oy / yil) ─────────────────────────────
    async def period_rev_cost(date_filter) -> tuple[float, float]:
        filters = make_filters([date_filter])

        rev_r = await db.execute(
            select(func.coalesce(func.sum(Sale.total_amount), 0))
            .where(and_(*filters))
        )
        rev = float(rev_r.scalar())

        cost_r = await db.execute(
            select(func.coalesce(func.sum(_chart_cost_expr()), 0))
            .select_from(Sale)
            .join(SaleItem, Sale.id == SaleItem.sale_id)
            .join(Medicine, SaleItem.medicine_id == Medicine.id)
            .where(and_(*filters))
        )
        cost = float(cost_r.scalar())
        return rev, cost

    today_rev, today_cost = await period_rev_cost(sale_date == today)
    month_rev, month_cost = await period_rev_cost(sale_date >= today.replace(day=1))
    year_rev,  year_cost  = await period_rev_cost(sale_date >= date(today.year, 1, 1))

    return {
        "chart": chart_data,
        "kpi": {
            "today": {"revenue": round(today_rev), "profit": round(today_rev - today_cost)},
            "month": {"revenue": round(month_rev), "profit": round(month_rev - month_cost)},
            "year":  {"revenue": round(year_rev),  "profit": round(year_rev  - year_cost)},
        },
    }


@router.get("/sales/summary")
async def sales_summary(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    filters = [Sale.status == "completed"]
    if pid:
        filters.append(Sale.pharmacy_id == pid)
    if bid:
        filters.append(Sale.branch_id == bid)
    if date_from:
        filters.append(func.date(Sale.created_at) >= date_from)
    if date_to:
        filters.append(func.date(Sale.created_at) <= date_to)

    total_res = await db.execute(
        select(func.sum(Sale.total_amount), func.count(Sale.id)).where(and_(*filters))
    )
    total_amount, total_count = total_res.one()

    daily_res = await db.execute(
        select(
            func.date(Sale.created_at).label("day"),
            func.sum(Sale.total_amount).label("total"),
            func.count(Sale.id).label("count"),
        )
        .where(and_(*filters))
        .group_by(func.date(Sale.created_at))
        .order_by(func.date(Sale.created_at).desc())
        .limit(30)
    )
    daily = [{"date": str(row.day), "total": float(row.total or 0), "count": row.count} for row in daily_res]

    payment_res = await db.execute(
        select(Sale.payment_method, func.sum(Sale.total_amount), func.count(Sale.id))
        .where(and_(*filters))
        .group_by(Sale.payment_method)
    )
    by_payment = [
        {"method": row[0] or "unknown", "total": float(row[1] or 0), "count": row[2]}
        for row in payment_res
    ]

    return {
        "total_amount": float(total_amount or 0),
        "total_count": total_count or 0,
        "daily": daily,
        "by_payment_method": by_payment,
    }


@router.get("/sales/top-medicines")
async def top_medicines(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    limit: int = Query(10, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    filters = [Sale.status == "completed"]
    if pid:
        filters.append(Sale.pharmacy_id == pid)
    if bid:
        filters.append(Sale.branch_id == bid)
    if date_from:
        filters.append(func.date(Sale.created_at) >= date_from)
    if date_to:
        filters.append(func.date(Sale.created_at) <= date_to)

    result = await db.execute(
        select(
            SaleItem.medicine_id,
            Medicine.name,
            func.sum(SaleItem.quantity).label("total_qty"),
            func.sum(SaleItem.total_price).label("total_revenue"),
        )
        .join(Sale, SaleItem.sale_id == Sale.id)
        .join(Medicine, SaleItem.medicine_id == Medicine.id)
        .where(and_(*filters))
        .group_by(SaleItem.medicine_id, Medicine.name)
        .order_by(func.sum(SaleItem.quantity).desc())
        .limit(limit)
    )
    return [
        {
            "medicine_id": row.medicine_id,
            "name": row.name,
            "total_quantity": int(row.total_qty or 0),
            "total_revenue": float(row.total_revenue or 0),
        }
        for row in result
    ]


@router.get("/inventory/low-stock")
async def low_stock_report(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    query = select(Medicine).where(
        Medicine.is_active == True,
        Medicine.stock_quantity <= Medicine.min_stock_level,
    )
    if pid:
        query = query.where(Medicine.pharmacy_id == pid)
    if bid:
        query = query.where(Medicine.branch_id == bid)
    result = await db.execute(query.order_by(Medicine.stock_quantity.asc()))
    medicines = result.scalars().all()
    return [
        {
            "id": m.id,
            "name": m.name,
            "stock_quantity": m.stock_quantity,
            "min_stock_level": m.min_stock_level,
            "deficit": m.min_stock_level - m.stock_quantity,
        }
        for m in medicines
    ]


@router.get("/inventory/expiring")
async def expiring_medicines(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    days: int = Query(30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    threshold = date.today() + timedelta(days=days)
    query = select(Medicine).where(
        Medicine.is_active == True,
        Medicine.expire_date.is_not(None),
        Medicine.expire_date <= threshold,
    )
    if pid:
        query = query.where(Medicine.pharmacy_id == pid)
    if bid:
        query = query.where(Medicine.branch_id == bid)
    result = await db.execute(query.order_by(Medicine.expire_date.asc()))
    medicines = result.scalars().all()
    return [
        {
            "id": m.id,
            "name": m.name,
            "expire_date": str(m.expire_date),
            "stock_quantity": m.stock_quantity,
            "days_until_expiry": (m.expire_date - date.today()).days,
        }
        for m in medicines
    ]


@router.get("/inventory/logs")
async def inventory_logs(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    medicine_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    query = select(InventoryLog).join(Medicine, InventoryLog.medicine_id == Medicine.id)
    if pid:
        query = query.where(Medicine.pharmacy_id == pid)
    if bid:
        query = query.where(Medicine.branch_id == bid)
    if medicine_id:
        query = query.where(InventoryLog.medicine_id == medicine_id)
    if date_from:
        query = query.where(func.date(InventoryLog.created_at) >= date_from)
    if date_to:
        query = query.where(func.date(InventoryLog.created_at) <= date_to)
    query = query.order_by(InventoryLog.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    logs = result.scalars().all()
    return [
        {
            "id": l.id,
            "medicine_id": l.medicine_id,
            "user_id": l.user_id,
            "change_type": l.change_type,
            "quantity": l.quantity,
            "previous_stock": l.previous_stock,
            "new_stock": l.new_stock,
            "reason": l.reason,
            "created_at": l.created_at,
        }
        for l in logs
    ]


@router.get("/debts/summary")
async def debt_summary(
    pharmacy_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    pid = pharmacy_id or current_user.pharmacy_id
    filters = []
    if pid:
        filters.append(Debt.pharmacy_id == pid)

    result = await db.execute(
        select(
            func.sum(Debt.amount).label("total_amount"),
            func.sum(Debt.paid_amount).label("total_paid"),
            func.count(Debt.id).label("count"),
        ).where(and_(*filters))
    )
    row = result.one()
    total = float(row.total_amount or 0)
    paid = float(row.total_paid or 0)

    by_status_res = await db.execute(
        select(Debt.status, func.count(Debt.id), func.sum(Debt.amount))
        .where(and_(*filters))
        .group_by(Debt.status)
    )
    by_status = [
        {"status": r[0], "count": r[1], "amount": float(r[2] or 0)}
        for r in by_status_res
    ]

    return {
        "total_amount": total,
        "total_paid": paid,
        "remaining": total - paid,
        "total_count": row.count or 0,
        "by_status": by_status,
    }


@router.get("/dashboard/pharmacy")
async def pharmacy_dashboard(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    pid, bid = _resolve_scope(current_user, role_name, pharmacy_id, branch_id)
    if not pid:
        return {
            "today_sales": 0, "today_count": 0,
            "month_sales": 0, "month_count": 0,
            "medicine_count": 0, "total_stock": 0,
            "low_stock_count": 0, "debt_count": 0, "total_debt": 0,
        }
    today = date.today()
    month_start = today.replace(day=1)

    sales_filters = [Sale.pharmacy_id == pid, Sale.status == "completed"]
    if bid:
        sales_filters.append(Sale.branch_id == bid)

    # cost_per_sell_unit: yangi sotuvlarda cost_price sell unitga moslashtirilgan.
    # Eski sotuvlar (cost_price=0) uchun medicine.cost_price / unit_quantity fallback.
    def _cost_expr():
        unit_qty = func.coalesce(SaleItem.unit_quantity, 1)
        fallback = case(
            (and_(SaleItem.sell_unit != Medicine.unit, unit_qty > 1), Medicine.cost_price / unit_qty),
            else_=Medicine.cost_price,
        )
        return SaleItem.quantity * func.coalesce(func.nullif(SaleItem.cost_price, 0), fallback)

    # Revenue = Sale.total_amount (chegirma hisobga olingan, eng to'g'ri raqam)
    async def _revenue_count(extra_filters: list):
        row = (await db.execute(
            select(
                func.coalesce(func.sum(Sale.total_amount), 0).label("revenue"),
                func.count(Sale.id).label("cnt"),
            ).where(*sales_filters, *extra_filters)
        )).one()
        return float(row.revenue), int(row.cnt)

    # Cost = SUM(item.quantity * cost_per_sell_unit) — alohida query
    async def _total_cost(extra_filters: list) -> float:
        scalar = (await db.execute(
            select(func.coalesce(func.sum(_cost_expr()), 0))
            .select_from(SaleItem)
            .join(Sale, SaleItem.sale_id == Sale.id)
            .join(Medicine, SaleItem.medicine_id == Medicine.id)
            .where(*sales_filters, *extra_filters)
        )).scalar()
        return float(scalar or 0)

    today_f = [func.date(Sale.created_at) == today]
    month_f = [func.date(Sale.created_at) >= month_start]

    today_revenue, today_count = await _revenue_count(today_f)
    today_cost                 = await _total_cost(today_f)
    today_profit               = today_revenue - today_cost

    month_revenue, month_count = await _revenue_count(month_f)
    month_cost                 = await _total_cost(month_f)
    month_profit               = month_revenue - month_cost

    medicines_query = select(
        func.count(Medicine.id),
        func.sum(Medicine.stock_quantity),
        func.sum(Medicine.stock_quantity * Medicine.cost_price),
        func.sum(Medicine.stock_quantity * Medicine.price),
    ).where(Medicine.pharmacy_id == pid, Medicine.is_active == True)
    if bid:
        medicines_query = medicines_query.where(Medicine.branch_id == bid)
    medicines_res = await db.execute(medicines_query)
    med_count, total_stock, inventory_cost_value, inventory_sell_value = medicines_res.one()

    low_stock_query = select(func.count(Medicine.id)).where(
        Medicine.pharmacy_id == pid,
        Medicine.is_active == True,
        Medicine.stock_quantity <= Medicine.min_stock_level,
    )
    if bid:
        low_stock_query = low_stock_query.where(Medicine.branch_id == bid)
    low_stock_res = await db.execute(low_stock_query)
    low_stock_count = low_stock_res.scalar()

    debt_res = await db.execute(
        select(func.sum(Debt.amount - Debt.paid_amount))
        .where(Debt.pharmacy_id == pid, Debt.status.in_(["unpaid", "partial"]))
    )
    total_debt = debt_res.scalar()

    pending_orders_res = await db.execute(
        select(func.count(Order.id))
        .where(Order.pharmacy_id == pid, Order.status == "pending")
    )
    pending_orders = pending_orders_res.scalar()

    # So'nggi 7 kun uchun sotuv grafik: revenue va cost alohida querylar
    week_ago = today - timedelta(days=6)
    week_f   = [func.date(Sale.created_at) >= week_ago]

    # Daromad kun bo'yicha (Sale.total_amount)
    rev_rows = (await db.execute(
        select(
            func.date(Sale.created_at).label("day"),
            func.sum(Sale.total_amount).label("revenue"),
            func.count(Sale.id).label("count"),
        )
        .where(*sales_filters, *week_f)
        .group_by(func.date(Sale.created_at))
        .order_by(func.date(Sale.created_at).asc())
    )).all()

    # Tan narx kun bo'yicha (SaleItem → Medicine)
    cost_rows = (await db.execute(
        select(
            func.date(Sale.created_at).label("day"),
            func.sum(_cost_expr()).label("cost"),
        )
        .select_from(SaleItem)
        .join(Sale, SaleItem.sale_id == Sale.id)
        .join(Medicine, SaleItem.medicine_id == Medicine.id)
        .where(*sales_filters, *week_f)
        .group_by(func.date(Sale.created_at))
    )).all()
    cost_by_day = {str(r.day): float(r.cost or 0) for r in cost_rows}

    weekly = [
        {
            "date": str(r.day),
            "total": float(r.revenue or 0),
            "profit": float(r.revenue or 0) - cost_by_day.get(str(r.day), 0.0),
            "count": r.count,
        }
        for r in rev_rows
    ]

    return {
        "today_sales": {
            "amount": today_revenue,
            "profit": today_profit,
            "count": today_count,
        },
        "month_sales": {
            "amount": month_revenue,
            "profit": month_profit,
            "count": month_count,
        },
        "medicines": {
            "count": med_count or 0,
            "total_stock": int(total_stock or 0),
            "inventory_cost_value": float(inventory_cost_value or 0),
            "inventory_sell_value": float(inventory_sell_value or 0),
        },
        "low_stock_count": low_stock_count or 0,
        "total_debt": float(total_debt or 0),
        "pending_orders": pending_orders or 0,
        "weekly_sales": weekly,
    }


@router.get("/dashboard/owner")
async def owner_dashboard(
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    today = date.today()
    month_start = today.replace(day=1)
    year_start = date(today.year, 1, 1)

    # ── Dorixonalar ───────────────────────────────────────────
    total_pharmacies = (await db.execute(select(func.count(Pharmacy.id)))).scalar() or 0
    active_pharmacies = (await db.execute(
        select(func.count(Pharmacy.id)).where(Pharmacy.is_active == True)
    )).scalar() or 0
    blocked_pharmacies = (await db.execute(
        select(func.count(Pharmacy.id)).where(Pharmacy.is_blocked == True)
    )).scalar() or 0

    # ── Zavodlar / distribyutorlar ────────────────────────────
    total_factories = (await db.execute(select(func.count(Factory.id)))).scalar() or 0
    active_factories = (await db.execute(
        select(func.count(Factory.id)).where(Factory.is_active == True)
    )).scalar() or 0
    blocked_factories = (await db.execute(
        select(func.count(Factory.id)).where(Factory.is_blocked == True)
    )).scalar() or 0

    # ── Obuna to'lovlari (jami, bu oy, bu yil) ───────────────
    def _pay_sum(extra_filters: list):
        return (
            select(func.coalesce(func.sum(Payment.amount), 0))
            .where(Payment.status == "completed", *extra_filters)
        )

    total_pharmacy_payments = float((await db.execute(
        _pay_sum([Payment.pharmacy_id.is_not(None)])
    )).scalar() or 0)

    total_factory_payments = float((await db.execute(
        _pay_sum([Payment.factory_id.is_not(None)])
    )).scalar() or 0)

    month_pharmacy_payments = float((await db.execute(
        _pay_sum([Payment.pharmacy_id.is_not(None),
                  func.date(Payment.created_at) >= month_start])
    )).scalar() or 0)

    month_factory_payments = float((await db.execute(
        _pay_sum([Payment.factory_id.is_not(None),
                  func.date(Payment.created_at) >= month_start])
    )).scalar() or 0)

    year_pharmacy_payments = float((await db.execute(
        _pay_sum([Payment.pharmacy_id.is_not(None),
                  func.date(Payment.created_at) >= year_start])
    )).scalar() or 0)

    year_factory_payments = float((await db.execute(
        _pay_sum([Payment.factory_id.is_not(None),
                  func.date(Payment.created_at) >= year_start])
    )).scalar() or 0)

    # ── Zavod marketplace daromadi (buyurtmalar) ──────────────
    def _order_rev(extra_filters: list):
        return (
            select(func.coalesce(func.sum(OrderItem.total_price), 0))
            .select_from(OrderItem)
            .join(Order, OrderItem.order_id == Order.id)
            .where(Order.status == "delivered", *extra_filters)
        )

    total_order_revenue = float((await db.execute(_order_rev([]))).scalar() or 0)

    month_order_revenue = float((await db.execute(
        _order_rev([cast(Order.created_at, Date) >= month_start])
    )).scalar() or 0)

    year_order_revenue = float((await db.execute(
        _order_rev([cast(Order.created_at, Date) >= year_start])
    )).scalar() or 0)

    # ── Obuna muddati tugayotganlar ───────────────────────────
    expiring_soon = datetime.now(timezone.utc) + timedelta(days=7)
    expiring_pharmacies = (await db.execute(
        select(func.count(Pharmacy.id)).where(
            Pharmacy.subscription_end.is_not(None),
            Pharmacy.subscription_end <= expiring_soon,
            Pharmacy.is_active == True,
        )
    )).scalar() or 0
    expiring_factories = (await db.execute(
        select(func.count(Factory.id)).where(
            Factory.subscription_end.is_not(None),
            Factory.subscription_end <= expiring_soon,
            Factory.is_active == True,
        )
    )).scalar() or 0

    # ── So'nggi 12 oy — har oy daromad (obuna + buyurtma) ────
    # Bir xil expression object SELECT va GROUP BY uchun ishlatiladi
    ym_expr = func.to_char(cast(Payment.created_at, Date), "YYYY-MM")
    months_res = await db.execute(
        select(
            ym_expr.label("ym"),
            func.sum(Payment.amount).label("total"),
            func.sum(case((Payment.pharmacy_id.is_not(None), Payment.amount), else_=0)).label("pharmacy_total"),
            func.sum(case((Payment.factory_id.is_not(None), Payment.amount), else_=0)).label("factory_total"),
        )
        .where(
            Payment.status == "completed",
            cast(Payment.created_at, Date) >= date(today.year - 1, today.month, 1),
        )
        .group_by(ym_expr)
        .order_by(ym_expr)
    )

    monthly_payments = []
    for r in months_res:
        ym = str(r.ym)
        try:
            label = datetime.strptime(ym, "%Y-%m").strftime("%b %Y")
        except Exception:
            label = ym
        monthly_payments.append({
            "label": label,
            "total": round(float(r.total or 0)),
            "pharmacy": round(float(r.pharmacy_total or 0)),
            "factory": round(float(r.factory_total or 0)),
        })

    # ── Marketplace komissiya daromadi ───────────────────────
    def _commission_sum(extra_filters: list):
        return (
            select(func.coalesce(func.sum(CommissionRecord.commission_amount), 0))
            .where(*extra_filters)
        )

    total_commission = float((await db.execute(_commission_sum([]))).scalar() or 0)
    month_commission = float((await db.execute(
        _commission_sum([cast(CommissionRecord.created_at, Date) >= month_start])
    )).scalar() or 0)
    year_commission = float((await db.execute(
        _commission_sum([cast(CommissionRecord.created_at, Date) >= year_start])
    )).scalar() or 0)
    today_commission = float((await db.execute(
        _commission_sum([cast(CommissionRecord.created_at, Date) == today])
    )).scalar() or 0)

    settings_res = await db.execute(select(MarketplaceSettings).where(MarketplaceSettings.id == 1))
    settings = settings_res.scalar_one_or_none()
    current_commission_percent = float(settings.commission_percent) if settings else 1.0

    return {
        "pharmacies": {
            "total": total_pharmacies,
            "active": active_pharmacies,
            "blocked": blocked_pharmacies,
        },
        "factories": {
            "total": total_factories,
            "active": active_factories,
            "blocked": blocked_factories,
        },
        "payments": {
            "pharmacy": {
                "total": round(total_pharmacy_payments),
                "month": round(month_pharmacy_payments),
                "year": round(year_pharmacy_payments),
            },
            "factory": {
                "total": round(total_factory_payments),
                "month": round(month_factory_payments),
                "year": round(year_factory_payments),
            },
        },
        "order_revenue": {
            "total": round(total_order_revenue),
            "month": round(month_order_revenue),
            "year": round(year_order_revenue),
        },
        "marketplace_commission": {
            "current_percent": current_commission_percent,
            "today": round(today_commission),
            "month": round(month_commission),
            "year": round(year_commission),
            "total": round(total_commission),
        },
        "expiring_subscriptions": {
            "pharmacies": expiring_pharmacies,
            "factories": expiring_factories,
        },
        "monthly_chart": monthly_payments,
    }


@router.get("/dashboard/factory")
async def factory_dashboard(
    factory_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    fid = factory_id or current_user.factory_id

    # Mahsulotlar — product IDs and stock come from tenant DB (or central if tenant not set)
    pr = await t_db.execute(
        select(MarketplaceProduct.id, MarketplaceProduct.stock_available)
        .where(MarketplaceProduct.factory_id == fid, MarketplaceProduct.is_active == True)
    )
    prod_rows = pr.fetchall()
    prod_count = len(prod_rows)
    total_available = sum([(row[1] or 0) for row in prod_rows]) if prod_count else 0

    # Buyurtmalar (barcha holat)
    # To avoid cross-DB joins, fetch factory product ids from tenant DB and
    # use them to filter central OrderItems
    prod_ids_res = await t_db.execute(select(MarketplaceProduct.id).where(MarketplaceProduct.factory_id == fid))
    product_ids = [r[0] for r in prod_ids_res.fetchall()]

    def order_base():
        return (
            select(func.count(func.distinct(Order.id)))
            .select_from(Order)
            .join(OrderItem, Order.id == OrderItem.order_id)
            .where(OrderItem.product_id.in_(product_ids))
        )

    pending_orders = (await db.execute(
        order_base().where(Order.status == "pending")
    )).scalar() or 0

    confirmed_orders = (await db.execute(
        order_base().where(Order.status.in_(["confirmed", "shipped", "delivered"]))
    )).scalar() or 0

    # Daromad (delivered buyurtmalar) — sum OrderItem.total_price for product_ids
    rev_base = (
        select(func.coalesce(func.sum(OrderItem.total_price), 0))
        .select_from(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(OrderItem.product_id.in_(product_ids))
    )
    today = date.today()
    total_revenue = float((await db.execute(
        rev_base.where(Order.status == "delivered")
    )).scalar() or 0)

    today_revenue = float((await db.execute(
        rev_base.where(Order.status == "delivered", cast(Order.created_at, Date) == today)
    )).scalar() or 0)

    month_revenue = float((await db.execute(
        rev_base.where(Order.status == "delivered",
                       cast(Order.created_at, Date) >= today.replace(day=1))
    )).scalar() or 0)

    # Jami buyurtmalar soni
    total_orders = (await db.execute(
        order_base()
    )).scalar() or 0

    return {
        "products": {"count": prod_count or 0, "total_available": int(total_available or 0)},
        "pending_orders": pending_orders,
        "confirmed_orders": confirmed_orders,
        "total_orders": total_orders,
        "revenue": {
            "total": round(total_revenue),
            "today": round(today_revenue),
            "month": round(month_revenue),
        },
    }


@router.get("/factory/chart")
async def factory_chart(
    period: str = Query("monthly"),
    factory_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    """Factory marketplace buyurtmalari bo'yicha daromad grafigi."""
    fid = factory_id or current_user.factory_id
    today = date.today()

    if period == "daily":
        date_from = today - timedelta(days=29)
        group_expr = cast(cast(Order.created_at, Date), String)
        def label_fn(k): return datetime.strptime(k, "%Y-%m-%d").strftime("%d %b")
    elif period == "yearly":
        date_from = date(today.year - 4, 1, 1)
        group_expr = func.to_char(Order.created_at, "YYYY")
        def label_fn(k): return k
    else:
        date_from = date(today.year - 1, today.month, 1)
        group_expr = func.to_char(cast(Order.created_at, Date), "YYYY-MM")
        def label_fn(k): return datetime.strptime(k, "%Y-%m").strftime("%b %Y")

    # Fetch product ids from tenant DB and use them to avoid cross-DB joins
    prod_ids_res = await t_db.execute(select(MarketplaceProduct.id).where(MarketplaceProduct.factory_id == fid))
    product_ids = [r[0] for r in prod_ids_res.fetchall()]

    rows = (await db.execute(
        select(
            group_expr.label("gkey"),
            func.coalesce(func.sum(OrderItem.total_price), 0).label("revenue"),
            func.count(func.distinct(Order.id)).label("cnt"),
        )
        .select_from(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .where(
            OrderItem.product_id.in_(product_ids),
            Order.status.in_(["confirmed", "shipped", "delivered"]),
            cast(Order.created_at, Date) >= date_from,
        )
        .group_by(group_expr)
        .order_by(group_expr)
    )).all()

    chart = [
        {
            "label": label_fn(str(r.gkey)),
            "revenue": round(float(r.revenue)),
            "orders": r.cnt,
        }
        for r in rows
    ]
    return {"chart": chart}
