import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from datetime import datetime

from app.database import get_db
from app.models.order import Order, OrderItem
from app.models.marketplace import MarketplaceProduct, FactoryInventoryLog
from app.models.commission import MarketplaceSettings, CommissionRecord
from app.schemas.order import OrderCreate, OrderUpdate, OrderResponse, OrderItemResponse
from app.core.deps import get_current_user, get_tenant_db_for_current_user
from app.models.user import User, UserRole

router = APIRouter(prefix="/orders", tags=["Orders"])


def generate_order_number() -> str:
    import random
    return f"ORD-{datetime.now().strftime('%Y%m%d')}-{random.randint(1000, 9999)}"


@router.get("", response_model=List[OrderResponse])
async def list_orders(
    pharmacy_id: Optional[str] = None,
    factory_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    try:
        role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
        user_role_obj = role_res.scalar_one_or_none()
        role_str = user_role_obj.role if user_role_obj else None

        query = select(Order)

        if role_str == "owner":
            pass  # Hamma buyurtmalarni ko'radi
        elif current_user.factory_id:
            # Factory user — faqat o'z mahsulotlariga tegishli buyurtmalar
            factory_order_ids = select(OrderItem.order_id).join(
                MarketplaceProduct, OrderItem.product_id == MarketplaceProduct.id
            ).where(MarketplaceProduct.factory_id == current_user.factory_id)
            query = query.where(Order.id.in_(factory_order_ids))
        else:
            if pharmacy_id and pharmacy_id != current_user.pharmacy_id and current_user.pharmacy_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")
            pid = current_user.pharmacy_id or pharmacy_id
            if pid:
                query = query.where(Order.pharmacy_id == pid)

        if status:
            query = query.where(Order.status == status)

        query = query.order_by(Order.created_at.desc()).offset(skip).limit(limit)
        result = await db.execute(query)
        orders = result.scalars().all()

        # Barcha order ID lar
        all_order_ids = [o.id for o in orders]
        items_map: dict = {}
        order_factory_map: dict = {}

        if all_order_ids:
            from app.models.factory import Factory

            # Barcha ustunlarni alohida select — ORM model + label birga kelganda
            # factory_id yo'qolishi muammosini oldini oladi
            join_res = await db.execute(
                select(
                    OrderItem.id.label("oi_id"),
                    OrderItem.order_id.label("oi_order_id"),
                    OrderItem.product_id.label("oi_product_id"),
                    OrderItem.quantity.label("oi_quantity"),
                    OrderItem.unit_price.label("oi_unit_price"),
                    OrderItem.total_price.label("oi_total_price"),
                    OrderItem.created_at.label("oi_created_at"),
                    MarketplaceProduct.name.label("mp_name"),
                    MarketplaceProduct.unit.label("mp_unit"),
                    MarketplaceProduct.factory_id.label("mp_factory_id"),
                )
                .join(MarketplaceProduct, OrderItem.product_id == MarketplaceProduct.id, isouter=True)
                .where(OrderItem.order_id.in_(all_order_ids))
            )
            joined_rows = join_res.all()

            # Factory nomlarini bir so'rovda olish
            factory_ids_set = {r.mp_factory_id for r in joined_rows if r.mp_factory_id}
            factory_map: dict = {}
            if factory_ids_set:
                fac_res = await db.execute(
                    select(Factory).where(Factory.id.in_(factory_ids_set))
                )
                for f in fac_res.scalars().all():
                    factory_map[f.id] = f.name

            for row in joined_rows:
                fid = row.mp_factory_id

                # Birinchi itemdan factory nomini saqlaymiz
                if fid and row.oi_order_id not in order_factory_map:
                    order_factory_map[row.oi_order_id] = factory_map.get(fid, "—")

                items_map.setdefault(row.oi_order_id, []).append({
                    "id": row.oi_id,
                    "order_id": row.oi_order_id,
                    "product_id": row.oi_product_id,
                    "product_name": row.mp_name or "—",
                    "product_unit": row.mp_unit or "dona",
                    "quantity": row.oi_quantity,
                    "unit_price": float(row.oi_unit_price),
                    "total_price": float(row.oi_total_price),
                    "created_at": row.oi_created_at,
                })

        # Pharmacy nomlarini olish
        pharmacy_ids = {o.pharmacy_id for o in orders if o.pharmacy_id}
        pharmacy_map = {}
        if pharmacy_ids:
            from app.models.pharmacy import Pharmacy
            ph_res = await db.execute(
                select(Pharmacy).where(Pharmacy.id.in_(pharmacy_ids))
            )
            for ph in ph_res.scalars().all():
                pharmacy_map[ph.id] = ph.name

        # Komissiya yozuvlarini olish
        commission_map: dict = {}
        if all_order_ids:
            comm_res = await db.execute(
                select(
                    CommissionRecord.order_id,
                    CommissionRecord.commission_percent,
                    CommissionRecord.commission_amount,
                ).where(CommissionRecord.order_id.in_(all_order_ids))
            )
            for row in comm_res.all():
                commission_map[row.order_id] = {
                    "percent": float(row.commission_percent),
                    "amount": float(row.commission_amount),
                }

        response = []
        for order in orders:
            items = [
                OrderItemResponse(**item_dict)
                for item_dict in items_map.get(order.id, [])
            ]
            comm = commission_map.get(order.id)
            response.append(OrderResponse(
                id=order.id,
                order_number=order.order_number,
                pharmacy_id=order.pharmacy_id,
                pharmacy_name=pharmacy_map.get(order.pharmacy_id, "—") if order.pharmacy_id else None,
                factory_name=order_factory_map.get(order.id),
                user_id=order.user_id,
                status=order.status,
                total_amount=float(order.total_amount),
                commission_percent=comm["percent"] if comm else None,
                commission_amount=comm["amount"] if comm else None,
                notes=order.notes,
                created_at=order.created_at,
                updated_at=order.updated_at,
                items=items,
            ))
        return response

    except Exception as e:
        import traceback
        print("LIST_ORDERS ERROR:", traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", status_code=201)
async def create_order(
    payload: OrderCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="Order must have at least one item")

    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None

    if role_name == "owner":
        pharmacy_id = payload.pharmacy_id or current_user.pharmacy_id
    else:
        pharmacy_id = current_user.pharmacy_id
        if not pharmacy_id:
            raise HTTPException(status_code=400, detail="No pharmacy assigned to user")
    total = 0.0

    order = Order(
        id=str(uuid.uuid4()),
        order_number=generate_order_number(),
        pharmacy_id=pharmacy_id,
        user_id=current_user.id,
        notes=payload.notes,
        status="pending",
        total_amount=0,
    )
    db.add(order)
    await db.flush()  # order.id ni olish uchun

    for item_data in payload.items:
        prod_result = await t_db.execute(
            select(MarketplaceProduct).where(MarketplaceProduct.id == item_data.product_id)
        )
        product = prod_result.scalar_one_or_none()
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item_data.product_id} not found")
        if item_data.quantity < product.min_order_quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Minimum order quantity for '{product.name}' is {product.min_order_quantity}",
            )

        item_total = item_data.unit_price * item_data.quantity
        total += item_total

        order_item = OrderItem(
            id=str(uuid.uuid4()),
            order_id=order.id,
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            unit_price=item_data.unit_price,
            total_price=item_total,
        )
        db.add(order_item)  # ✅ db ga (t_db emas)

    order.total_amount = total
    db.add(order)           # ✅ db ga (t_db emas)
    await db.commit()       # ✅ db.commit (t_db emas)
    await db.refresh(order)
    return {
        "id": order.id,
        "order_number": order.order_number,
        "total_amount": float(order.total_amount),
    }


@router.get("/{order_id}")
async def get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None

    if role_name not in ("owner",):
        if current_user.factory_id:
            pass  # factory owner sees orders they need to fulfill
        elif current_user.pharmacy_id and order.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")

    items_res = await db.execute(select(OrderItem).where(OrderItem.order_id == order.id))
    items = items_res.scalars().all()

    product_ids = list({i.product_id for i in items})
    product_map: dict = {}
    if product_ids:
        pr = await t_db.execute(
            select(MarketplaceProduct).where(MarketplaceProduct.id.in_(product_ids))
        )
        for p in pr.scalars().all():
            product_map[p.id] = {"name": p.name, "unit": p.unit}

    return {
        "id": order.id,
        "order_number": order.order_number,
        "pharmacy_id": order.pharmacy_id,
        "user_id": order.user_id,
        "status": order.status,
        "total_amount": float(order.total_amount),
        "notes": order.notes,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
        "items": [
            {
                "id": item.id,
                "order_id": item.order_id,
                "product_id": item.product_id,
                "product_name": product_map.get(item.product_id, {}).get("name", "—"),
                "product_unit": product_map.get(item.product_id, {}).get("unit", "dona"),
                "quantity": item.quantity,
                "unit_price": float(item.unit_price),
                "total_price": float(item.total_price),
                "created_at": item.created_at,
            }
            for item in items
        ],
    }


@router.patch("/{order_id}")
async def update_order(
    order_id: str,
    payload: OrderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # Ruxsat tekshiruvi
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    user_role_obj = role_res.scalar_one_or_none()
    role_str = user_role_obj.role if user_role_obj else None

    if role_str != "owner":
        if role_str == "factory_owner":
            items_res = await db.execute(select(OrderItem).where(OrderItem.order_id == order.id))
            items = items_res.scalars().all()
            can_update = False
            for item in items:
                pr = await t_db.execute(
                    select(MarketplaceProduct).where(MarketplaceProduct.id == item.product_id)
                )
                product = pr.scalar_one_or_none()
                if product and product.factory_id == current_user.factory_id:
                    can_update = True
                    break
            if not can_update:
                raise HTTPException(status_code=403, detail="Not enough permissions")
        else:
            if order.pharmacy_id != current_user.pharmacy_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")

    old_status = order.status
    new_status = payload.status

    # pending → confirmed: ombordan chiqim
    if old_status == "pending" and new_status == "confirmed":
        items_res = await db.execute(select(OrderItem).where(OrderItem.order_id == order.id))
        items = items_res.scalars().all()
        for item in items:
            pr = await t_db.execute(
                select(MarketplaceProduct).where(MarketplaceProduct.id == item.product_id)
            )
            product = pr.scalar_one_or_none()
            if not product:
                continue
            if product.stock_available < item.quantity:
                raise HTTPException(
                    status_code=400,
                    detail=f"'{product.name}' zaxirasi yetarli emas. Mavjud: {product.stock_available}, kerak: {item.quantity}",
                )
            old_stock = product.stock_available
            product.stock_available -= item.quantity
            log = FactoryInventoryLog(
                id=str(uuid.uuid4()),
                factory_id=product.factory_id or "",
                product_id=product.id,
                user_id=current_user.id,
                change_type="out",
                quantity=item.quantity,
                previous_stock=old_stock,
                new_stock=product.stock_available,
                reason=f"Buyurtma #{order.order_number} tasdiqlandi",
            )
            t_db.add(log)
            t_db.add(product)
        await t_db.commit()  # ✅ marketplace o'zgarishlarini saqlash

        # Komissiya hisoblash va saqlash
        settings_res = await db.execute(
            select(MarketplaceSettings).where(MarketplaceSettings.id == 1)
        )
        settings = settings_res.scalar_one_or_none()
        commission_pct = float(settings.commission_percent) if settings else 1.0

        if commission_pct > 0:
            order_total = float(order.total_amount)
            commission_amount = round(order_total * commission_pct / 100, 2)

            # factory_id ni birinchi item mahsulotidan topamiz
            factory_id_for_record: str | None = None
            items_for_fid_res = await db.execute(
                select(OrderItem).where(OrderItem.order_id == order.id)
            )
            items_for_fid = items_for_fid_res.scalars().all()
            if items_for_fid:
                first_product_res = await t_db.execute(
                    select(MarketplaceProduct).where(
                        MarketplaceProduct.id == items_for_fid[0].product_id
                    )
                )
                first_product = first_product_res.scalar_one_or_none()
                if first_product:
                    factory_id_for_record = first_product.factory_id

            commission_record = CommissionRecord(
                id=str(uuid.uuid4()),
                order_id=order.id,
                order_number=order.order_number,
                factory_id=factory_id_for_record,
                order_amount=order_total,
                commission_percent=commission_pct,
                commission_amount=commission_amount,
            )
            db.add(commission_record)

    # confirmed → cancelled: omborga qaytarish
    elif old_status == "confirmed" and new_status == "cancelled":
        items_res = await db.execute(select(OrderItem).where(OrderItem.order_id == order.id))
        items = items_res.scalars().all()
        for item in items:
            pr = await t_db.execute(
                select(MarketplaceProduct).where(MarketplaceProduct.id == item.product_id)
            )
            product = pr.scalar_one_or_none()
            if not product:
                continue
            old_stock = product.stock_available
            product.stock_available += item.quantity
            log = FactoryInventoryLog(
                id=str(uuid.uuid4()),
                factory_id=product.factory_id or "",
                product_id=product.id,
                user_id=current_user.id,
                change_type="in",
                quantity=item.quantity,
                previous_stock=old_stock,
                new_stock=product.stock_available,
                reason=f"Buyurtma #{order.order_number} bekor qilindi (qaytarildi)",
            )
            t_db.add(log)
            t_db.add(product)
        await t_db.commit()  # ✅ marketplace o'zgarishlarini saqlash

    if payload.status:
        order.status = payload.status
    if payload.notes is not None:
        order.notes = payload.notes

    db.add(order)
    await db.commit()  # ✅ order statusini saqlash
    return {"message": "Order updated", "status": order.status}


@router.patch("/{order_id}/status")
async def update_order_status(
    order_id: str,
    payload: OrderUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),  # ✅ qo'shildi
):
    """Eski endpoint — /status yo'li orqali ham ishlaydi."""
    return await update_order(order_id, payload, current_user, db, t_db)


@router.delete("/{order_id}")
async def cancel_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.pharmacy_id != current_user.pharmacy_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if order.status not in ("pending",):
        raise HTTPException(status_code=400, detail="Only pending orders can be cancelled")
    order.status = "cancelled"
    db.add(order)
    await db.commit()
    return {"message": "Order cancelled"}