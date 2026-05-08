from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, cast, Date, String, case, literal
from typing import Optional
from datetime import date, datetime
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.commission import MarketplaceSettings, CommissionRecord
from app.models.factory import Factory
from app.models.order import Order, OrderItem
from app.models.marketplace import MarketplaceProduct
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/marketplace/commission", tags=["Commission"])


class CommissionSettingsUpdate(BaseModel):
    commission_percent: float = Field(..., ge=0, le=100, description="Foiz (0-100)")


async def _get_or_create_settings(db: AsyncSession) -> MarketplaceSettings:
    result = await db.execute(select(MarketplaceSettings).where(MarketplaceSettings.id == 1))
    settings = result.scalar_one_or_none()
    if not settings:
        settings = MarketplaceSettings(id=1, commission_percent=1.00)
        db.add(settings)
        await db.commit()
        await db.refresh(settings)
    return settings


@router.get("/settings")
async def get_commission_settings(
    current_user: User = Depends(require_role("admin", "owner", "factory_owner", "distributor")),
    db: AsyncSession = Depends(get_db),
):
    """Joriy komissiya foizini olish."""
    settings = await _get_or_create_settings(db)
    return {
        "commission_percent": float(settings.commission_percent),
        "is_active": settings.is_active,
        "updated_at": settings.updated_at,
    }


@router.put("/settings")
async def update_commission_settings(
    payload: CommissionSettingsUpdate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    """Komissiya foizini o'zgartirish (faqat owner)."""
    settings = await _get_or_create_settings(db)
    settings.commission_percent = payload.commission_percent
    settings.updated_by = current_user.id
    db.add(settings)
    await db.commit()
    await db.refresh(settings)
    return {
        "message": f"Komissiya foizi {payload.commission_percent}% ga o'zgartirildi",
        "commission_percent": float(settings.commission_percent),
        "updated_at": settings.updated_at,
    }


@router.get("/records")
async def list_commission_records(
    factory_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    """Barcha komissiya yozuvlarini ko'rish."""
    query = select(CommissionRecord)
    if factory_id:
        query = query.where(CommissionRecord.factory_id == factory_id)
    if date_from:
        query = query.where(cast(CommissionRecord.created_at, Date) >= date_from)
    if date_to:
        query = query.where(cast(CommissionRecord.created_at, Date) <= date_to)

    query = query.order_by(CommissionRecord.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    records = result.scalars().all()

    # Factory nomlarini olish
    factory_ids = {r.factory_id for r in records if r.factory_id}
    factory_map: dict = {}
    if factory_ids:
        fac_res = await db.execute(select(Factory).where(Factory.id.in_(factory_ids)))
        for f in fac_res.scalars().all():
            factory_map[f.id] = f.name

    return [
        {
            "id": r.id,
            "order_id": r.order_id,
            "order_number": r.order_number,
            "factory_id": r.factory_id,
            "factory_name": factory_map.get(r.factory_id, "—") if r.factory_id else "—",
            "order_amount": float(r.order_amount),
            "commission_percent": float(r.commission_percent),
            "commission_amount": float(r.commission_amount),
            "created_at": r.created_at,
        }
        for r in records
    ]


@router.get("/my-stats")
async def my_commission_stats(
    current_user: User = Depends(require_role("factory_owner", "distributor")),
    db: AsyncSession = Depends(get_db),
):
    """Zavod/distributor komissiya statistikasi — barcha confirmed/shipped/delivered buyurtmalardan."""
    factory_id = current_user.factory_id

    settings_res = await db.execute(select(MarketplaceSettings).where(MarketplaceSettings.id == 1))
    settings = settings_res.scalar_one_or_none()
    current_percent = float(settings.commission_percent) if settings else 1.0

    if not factory_id:
        return {
            "current_commission_percent": current_percent,
            "summary": {"today": 0, "month": 0, "year": 0, "total": 0},
        }

    today = date.today()
    month_start = today.replace(day=1)
    year_start = date(today.year, 1, 1)

    # Shu zavodga tegishli barcha order_id larni topamiz
    factory_order_ids_q = (
        select(OrderItem.order_id)
        .join(MarketplaceProduct, OrderItem.product_id == MarketplaceProduct.id)
        .where(MarketplaceProduct.factory_id == factory_id)
        .distinct()
    )

    # Har bir buyurtma uchun komissiya summasi:
    # CommissionRecord bo'lsa — o'sha; bo'lmasa — total_amount * pct / 100
    comm_expr = case(
        (CommissionRecord.commission_amount.is_not(None), CommissionRecord.commission_amount),
        else_=Order.total_amount * current_percent / 100,
    )

    base_q = (
        select(Order.id, Order.created_at, comm_expr.label("comm"))
        .outerjoin(CommissionRecord, CommissionRecord.order_id == Order.id)
        .where(
            Order.id.in_(factory_order_ids_q),
            Order.status.in_(["confirmed", "shipped", "delivered"]),
        )
    )

    rows = (await db.execute(base_q)).all()

    def _sum(rows_list):
        return sum(float(r.comm or 0) for r in rows_list)

    total_val = _sum(rows)
    year_val  = _sum([r for r in rows if cast_date(r.created_at) >= year_start])
    month_val = _sum([r for r in rows if cast_date(r.created_at) >= month_start])
    today_val = _sum([r for r in rows if cast_date(r.created_at) == today])

    return {
        "current_commission_percent": current_percent,
        "summary": {
            "today": round(today_val),
            "month": round(month_val),
            "year":  round(year_val),
            "total": round(total_val),
        },
    }


def cast_date(dt) -> date:
    if isinstance(dt, datetime):
        return dt.date()
    if isinstance(dt, date):
        return dt
    return date.today()


@router.get("/stats")
async def commission_stats(
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    """Marketplace komissiya statistikasi — dashboard uchun."""
    today = date.today()
    month_start = today.replace(day=1)
    year_start = date(today.year, 1, 1)

    def _sum_query(extra_filters: list):
        return (
            select(
                func.coalesce(func.sum(CommissionRecord.commission_amount), 0).label("total"),
                func.coalesce(func.sum(CommissionRecord.order_amount), 0).label("order_total"),
                func.count(CommissionRecord.id).label("cnt"),
            )
            .where(*extra_filters)
        )

    all_row = (await db.execute(_sum_query([]))).one()
    month_row = (await db.execute(
        _sum_query([cast(CommissionRecord.created_at, Date) >= month_start])
    )).one()
    year_row = (await db.execute(
        _sum_query([cast(CommissionRecord.created_at, Date) >= year_start])
    )).one()
    today_row = (await db.execute(
        _sum_query([cast(CommissionRecord.created_at, Date) == today])
    )).one()

    # Oylik grafik (so'nggi 12 oy)
    ym_expr = func.to_char(cast(CommissionRecord.created_at, Date), "YYYY-MM")
    chart_rows = (await db.execute(
        select(
            ym_expr.label("ym"),
            func.coalesce(func.sum(CommissionRecord.commission_amount), 0).label("commission"),
            func.coalesce(func.sum(CommissionRecord.order_amount), 0).label("order_total"),
            func.count(CommissionRecord.id).label("cnt"),
        )
        .where(cast(CommissionRecord.created_at, Date) >= date(today.year - 1, today.month, 1))
        .group_by(ym_expr)
        .order_by(ym_expr)
    )).all()

    monthly_chart = []
    for r in chart_rows:
        ym = str(r.ym)
        try:
            label = datetime.strptime(ym, "%Y-%m").strftime("%b %Y")
        except Exception:
            label = ym
        monthly_chart.append({
            "label": label,
            "commission": round(float(r.commission)),
            "order_total": round(float(r.order_total)),
            "orders": r.cnt,
        })

    # Eng ko'p komissiya beruvchi zavodlar (top 5)
    top_factories_rows = (await db.execute(
        select(
            CommissionRecord.factory_id,
            func.coalesce(func.sum(CommissionRecord.commission_amount), 0).label("total_commission"),
            func.count(CommissionRecord.id).label("order_count"),
        )
        .where(CommissionRecord.factory_id.is_not(None))
        .group_by(CommissionRecord.factory_id)
        .order_by(func.sum(CommissionRecord.commission_amount).desc())
        .limit(5)
    )).all()

    factory_ids = [r.factory_id for r in top_factories_rows if r.factory_id]
    factory_map: dict = {}
    if factory_ids:
        fac_res = await db.execute(select(Factory).where(Factory.id.in_(factory_ids)))
        for f in fac_res.scalars().all():
            factory_map[f.id] = f.name

    top_factories = [
        {
            "factory_id": r.factory_id,
            "factory_name": factory_map.get(r.factory_id, "—"),
            "total_commission": round(float(r.total_commission)),
            "order_count": r.order_count,
        }
        for r in top_factories_rows
    ]

    # Joriy foiz
    settings_res = await db.execute(select(MarketplaceSettings).where(MarketplaceSettings.id == 1))
    settings = settings_res.scalar_one_or_none()
    current_percent = float(settings.commission_percent) if settings else 1.0

    return {
        "current_commission_percent": current_percent,
        "summary": {
            "today": {
                "commission": round(float(today_row.total)),
                "order_total": round(float(today_row.order_total)),
                "orders": today_row.cnt,
            },
            "month": {
                "commission": round(float(month_row.total)),
                "order_total": round(float(month_row.order_total)),
                "orders": month_row.cnt,
            },
            "year": {
                "commission": round(float(year_row.total)),
                "order_total": round(float(year_row.order_total)),
                "orders": year_row.cnt,
            },
            "all_time": {
                "commission": round(float(all_row.total)),
                "order_total": round(float(all_row.order_total)),
                "orders": all_row.cnt,
            },
        },
        "monthly_chart": monthly_chart,
        "top_factories": top_factories,
    }
