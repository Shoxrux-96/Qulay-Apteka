import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from typing import List, Optional

from app.database import get_db
from app.models.marketplace import MarketplaceProduct, FactoryInventoryLog
from app.models.factory import Factory
from app.schemas.marketplace import (
    MarketplaceProductCreate, MarketplaceProductUpdate, MarketplaceProductResponse,
    FactoryInventoryLogResponse, FactoryStockAdjustRequest,
)
from app.core.deps import get_current_user, require_role, get_tenant_db_for_current_user
from app.models.user import User, UserRole

router = APIRouter(prefix="/marketplace/products", tags=["Marketplace"])


@router.get("")
async def list_products(
    factory_id: Optional[str] = None,
    search: Optional[str] = None,
    category: Optional[str] = None,
    published_only: bool = False,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100000),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
    current_user: User = Depends(get_current_user),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    caller_role = role_res.scalar_one_or_none()
    role_name = caller_role.role if caller_role else None

    query = select(MarketplaceProduct).where(MarketplaceProduct.is_active == True)

    # Marketplace (dorixona ko'rinishi) — faqat publish qilinganlar
    if published_only:
        query = query.where(MarketplaceProduct.is_published == True)

    if factory_id:
        query = query.where(MarketplaceProduct.factory_id == factory_id)
    elif role_name == "factory_owner" and current_user.factory_id:
        query = query.where(MarketplaceProduct.factory_id == current_user.factory_id)

    if search:
        query = query.where(
            or_(
                MarketplaceProduct.name.ilike(f"%{search}%"),
                MarketplaceProduct.generic_name.ilike(f"%{search}%"),
                MarketplaceProduct.inn.ilike(f"%{search}%"),
            )
        )
    if category:
        query = query.where(MarketplaceProduct.category == category)
    result = await t_db.execute(query.offset(skip).limit(limit))
    products = result.scalars().all()

    # Enrich with factory details
    factory_ids = list({p.factory_id for p in products if p.factory_id})
    factory_map: dict = {}
    if factory_ids:
        fr = await db.execute(select(Factory).where(Factory.id.in_(factory_ids)))
        for f in fr.scalars().all():
            factory_map[f.id] = {
                "name": f.name,
                "phone": f.phone,
                "region_name": f.region_name,
                "country": f.country,
            }

    rows = []
    for p in products:
        finfo = factory_map.get(p.factory_id, {})
        rows.append({
            "id": p.id,
            "name": p.name,
            "generic_name": p.generic_name,
            "inn": p.inn,
            "category": p.category,
            "manufacturer": p.manufacturer,
            "manufacturer_country": p.manufacturer_country,
            "description": p.description,
            "unit": p.unit,
            "price": float(p.price),
            "discount_percent": float(p.discount_percent) if p.discount_percent else 0,
            "min_order_quantity": p.min_order_quantity,
            "stock_available": p.stock_available,
            "batch_number": p.batch_number,
            "expire_date": str(p.expire_date) if p.expire_date else None,
            "storage_temperature": p.storage_temperature,
            "image_url": p.image_url,
            "factory_id": p.factory_id,
            "factory_name": finfo.get("name", "—"),
            "factory_phone": finfo.get("phone"),
            "factory_region": finfo.get("region_name"),
            "factory_country": finfo.get("country"),
            "is_active": p.is_active,
            "is_published": p.is_published,
            "created_at": p.created_at,
            "updated_at": p.updated_at,
        })
    return rows


@router.post("", response_model=MarketplaceProductResponse, status_code=201)
async def create_product(
    payload: MarketplaceProductCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None
    if role_name not in ("owner", "factory_owner"):
        raise HTTPException(status_code=403, detail="Only factory owners can create products")

    data = payload.model_dump()
    if not data.get("factory_id") and current_user.factory_id:
        data["factory_id"] = current_user.factory_id
    product = MarketplaceProduct(id=str(uuid.uuid4()), **data)
    t_db.add(product)
    await t_db.flush()  # product.id ga ega bo'lish uchun

    # Boshlang'ich zaxira > 0 bo'lsa — avtomatik kirim logi
    if product.stock_available > 0:
        log = FactoryInventoryLog(
            id=str(uuid.uuid4()),
            factory_id=product.factory_id or current_user.factory_id or "",
            product_id=product.id,
            user_id=current_user.id,
            change_type="in",
            quantity=product.stock_available,
            previous_stock=0,
            new_stock=product.stock_available,
            reason="Dori qo'shish (boshlang'ich kirim)",
        )
        t_db.add(log)

    await t_db.commit()
    await t_db.refresh(product)
    return product


@router.get("/inventory-logs")
async def get_factory_inventory_logs(
    factory_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(200, ge=1, le=2000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    """Zavod barcha ombor harakatlarini qaytaradi."""
    fid = factory_id or current_user.factory_id
    if not fid:
        return []
    result = await t_db.execute(
        select(FactoryInventoryLog)
        .where(FactoryInventoryLog.factory_id == fid)
        .order_by(FactoryInventoryLog.created_at.desc())
        .offset(skip).limit(limit)
    )
    logs = result.scalars().all()

    product_ids = list({l.product_id for l in logs})
    product_map: dict = {}
    if product_ids:
        pr = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id.in_(product_ids)))
        for p in pr.scalars().all():
            product_map[p.id] = {"name": p.name, "unit": p.unit}

    return [
        {
            "id": l.id,
            "product_id": l.product_id,
            "product_name": product_map.get(l.product_id, {}).get("name", "—"),
            "product_unit": product_map.get(l.product_id, {}).get("unit", "dona"),
            "change_type": l.change_type,
            "quantity": l.quantity,
            "previous_stock": l.previous_stock,
            "new_stock": l.new_stock,
            "reason": l.reason,
            "created_at": l.created_at,
        }
        for l in logs
    ]


@router.get("/{product_id}", response_model=MarketplaceProductResponse)
async def get_product(
    product_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    result = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id == product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@router.patch("/{product_id}", response_model=MarketplaceProductResponse)
async def update_product(
    product_id: str,
    payload: MarketplaceProductUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None

    result = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id == product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if role_name not in ("owner",) and current_user.factory_id and product.factory_id != current_user.factory_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if role_name not in ("owner", "factory_owner") and not current_user.factory_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)
    t_db.add(product)
    await t_db.commit()
    await t_db.refresh(product)
    return product


@router.post("/adjust-stock", response_model=MarketplaceProductResponse)
async def adjust_factory_stock(
    payload: FactoryStockAdjustRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None

    result = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id == payload.product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if role_name not in ("owner",) and current_user.factory_id and product.factory_id != current_user.factory_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if role_name not in ("owner", "factory_owner") and not current_user.factory_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    old_stock = product.stock_available
    if payload.change_type == "out":
        if product.stock_available < payload.quantity:
            raise HTTPException(status_code=400, detail="Insufficient stock")
        product.stock_available -= payload.quantity
    elif payload.change_type == "in":
        product.stock_available += payload.quantity
    else:
        product.stock_available = payload.quantity

    factory_id = product.factory_id or current_user.factory_id
    log = FactoryInventoryLog(
        id=str(uuid.uuid4()),
        factory_id=factory_id,
        product_id=product.id,
        user_id=current_user.id,
        change_type=payload.change_type,
        quantity=payload.quantity,
        previous_stock=old_stock,
        new_stock=product.stock_available,
        reason=payload.reason,
    )
    t_db.add(log)
    t_db.add(product)
    await t_db.commit()
    await t_db.refresh(product)
    return product


@router.get("/{product_id}/logs", response_model=List[FactoryInventoryLogResponse])
async def get_product_logs(
    product_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    result = await t_db.execute(
        select(FactoryInventoryLog)
        .where(FactoryInventoryLog.product_id == product_id)
        .order_by(FactoryInventoryLog.created_at.desc())
        .offset(skip).limit(limit)
    )
    return result.scalars().all()


@router.patch("/{product_id}/publish")
async def toggle_publish(
    product_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    """Mahsulotni Marketplace ga chiqarish yoki yashirish."""
    result = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id == product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    product.is_published = not product.is_published
    t_db.add(product)
    await t_db.commit()
    await t_db.refresh(product)
    return {
        "id": product.id,
        "is_published": product.is_published,
        "message": "Marketplace'ga chiqarildi" if product.is_published else "Marketplace'dan yashirildi",
    }


@router.delete("/{product_id}")
async def delete_product(
    product_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    result = await t_db.execute(select(MarketplaceProduct).where(MarketplaceProduct.id == product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    product.is_active = False
    t_db.add(product)
    await t_db.commit()
    return {"message": "Product deactivated"}
