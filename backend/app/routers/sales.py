import json
import uuid
from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_tenant_db_for_current_user
from app.database import get_db
from app.models.branch import Branch
from app.models.fiscal_receipt import FiscalReceipt
from app.models.medicine import InventoryLog, Medicine
from app.models.pharmacy import Pharmacy
from app.models.sale import Sale, SaleItem
from app.models.user import User, UserRole
from app.schemas.sale import SaleCreate, SaleResponse

router = APIRouter(prefix="/sales", tags=["Sales"])


def generate_sale_number() -> str:
    return f"SL-{datetime.now().strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6].upper()}"


async def _get_role_name(user_id: str, db: AsyncSession) -> Optional[str]:
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == user_id))
    role_row = role_res.scalar_one_or_none()
    return role_row.role if role_row else None


async def _assert_branch_in_pharmacy(
    branch_id: Optional[str],
    pharmacy_id: Optional[str],
    db: AsyncSession,
) -> None:
    if not branch_id:
        return
    if not pharmacy_id:
        raise HTTPException(status_code=400, detail="branch_id requires pharmacy_id")
    branch_res = await db.execute(select(Branch).where(Branch.id == branch_id))
    branch = branch_res.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=400, detail="Branch not found")
    if branch.pharmacy_id != pharmacy_id:
        raise HTTPException(status_code=400, detail="Branch does not belong to the selected pharmacy")


def _assert_sale_scope(sale: Sale, current_user: User, role_name: Optional[str]) -> None:
    if role_name == "owner":
        return
    if current_user.pharmacy_id and sale.pharmacy_id != current_user.pharmacy_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if current_user.branch_id and sale.branch_id != current_user.branch_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")


@router.get("", response_model=List[SaleResponse])
async def list_sales(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=10000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    query = select(Sale)

    if role_name == "owner":
        if pharmacy_id:
            query = query.where(Sale.pharmacy_id == pharmacy_id)
        if branch_id:
            query = query.where(Sale.branch_id == branch_id)
    else:
        effective_pharmacy_id = pharmacy_id or current_user.pharmacy_id
        if current_user.pharmacy_id and effective_pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        if effective_pharmacy_id:
            query = query.where(Sale.pharmacy_id == effective_pharmacy_id)
        if current_user.branch_id:
            if branch_id and branch_id != current_user.branch_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")
            query = query.where(Sale.branch_id == current_user.branch_id)
        elif branch_id:
            query = query.where(Sale.branch_id == branch_id)

    if date_from:
        query = query.where(func.date(Sale.created_at) >= date_from)
    if date_to:
        query = query.where(func.date(Sale.created_at) <= date_to)
    if status:
        query = query.where(Sale.status == status)

    query = query.order_by(Sale.created_at.desc()).offset(skip).limit(limit)
    result = await t_db.execute(query)
    sales = result.scalars().all()

    response = []
    for sale in sales:
        items_res = await t_db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id))
        items = items_res.scalars().all()
        response.append(
            {
                "id": sale.id,
                "sale_number": sale.sale_number,
                "pharmacy_id": sale.pharmacy_id,
                "branch_id": sale.branch_id,
                "user_id": sale.user_id,
                "customer_name": sale.customer_name,
                "total_amount": float(sale.total_amount),
                "discount": float(sale.discount),
                "payment_method": sale.payment_method,
                "status": sale.status,
                "notes": sale.notes,
                "created_at": sale.created_at,
                "items": [
                    {
                        "id": item.id,
                        "medicine_id": item.medicine_id,
                        "quantity": item.quantity,
                        "sell_unit": item.sell_unit,
                        "unit_quantity": item.unit_quantity,
                        "unit_price": float(item.unit_price),
                        "cost_price": float(item.cost_price),
                        "total_price": float(item.total_price),
                        "created_at": item.created_at,
                    }
                    for item in items
                ],
            }
        )
    return response


@router.post("", status_code=201)
async def create_sale(
    payload: SaleCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="Sale must have at least one item")

    role_name = await _get_role_name(current_user.id, db)

    if role_name in ("owner", "admin"):
        pharmacy_id = payload.pharmacy_id or current_user.pharmacy_id
        branch_id = payload.branch_id or current_user.branch_id
    else:
        pharmacy_id = current_user.pharmacy_id or payload.pharmacy_id
        branch_id = current_user.branch_id or payload.branch_id
        if current_user.pharmacy_id and payload.pharmacy_id and payload.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        if current_user.branch_id and payload.branch_id and payload.branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")

    # If still no pharmacy_id, try to infer from the first medicine in the sale
    if not pharmacy_id and payload.items:
        from app.models.medicine import Medicine as MedicineModel
        first_item = payload.items[0]
        med_res = await t_db.execute(
            select(MedicineModel).where(MedicineModel.id == first_item.medicine_id)
        )
        first_med = med_res.scalar_one_or_none()
        if first_med:
            pharmacy_id = first_med.pharmacy_id
            branch_id = branch_id or first_med.branch_id

    if not pharmacy_id:
        raise HTTPException(status_code=400, detail="pharmacy_id is required")
    await _assert_branch_in_pharmacy(branch_id, pharmacy_id, db)

    total = 0.0
    sale = Sale(
        id=str(uuid.uuid4()),
        sale_number=generate_sale_number(),
        pharmacy_id=pharmacy_id,
        branch_id=branch_id,
        user_id=current_user.id,
        customer_name=payload.customer_name,
        payment_method=payload.payment_method,
        discount=payload.discount or 0,
        notes=payload.notes,
        status="completed",
        total_amount=0,
    )
    t_db.add(sale)
    await t_db.flush()

    for item_data in payload.items:
        med_result = await t_db.execute(select(Medicine).where(Medicine.id == item_data.medicine_id))
        medicine = med_result.scalar_one_or_none()
        if not medicine:
            raise HTTPException(status_code=404, detail=f"Medicine {item_data.medicine_id} not found")
        if medicine.pharmacy_id != pharmacy_id:
            raise HTTPException(status_code=400, detail=f"'{medicine.name}' selected pharmacyga tegishli emas")
        if branch_id and medicine.branch_id != branch_id:
            raise HTTPException(status_code=400, detail=f"'{medicine.name}' tanlangan filialga tegishli emas")

        sell_unit = item_data.sell_unit or medicine.unit
        unit_qty = item_data.unit_quantity or medicine.unit_quantity or 1
        current_stock = float(medicine.stock_quantity)

        if sell_unit != medicine.unit and unit_qty > 1:
            stock_deduction = item_data.quantity / unit_qty
        else:
            stock_deduction = float(item_data.quantity)

        if current_stock < stock_deduction:
            available_in_sell = (
                int(current_stock * unit_qty)
                if sell_unit != medicine.unit and unit_qty > 1
                else int(current_stock)
            )
            raise HTTPException(
                status_code=400,
                detail=f"'{medicine.name}' uchun ombor yetarli emas. Mavjud: {available_in_sell} {sell_unit}",
            )

        item_total = item_data.unit_price * item_data.quantity
        total += item_total

        # cost_price must be per sell unit (not per base unit).
        # E.g. box costs 10 000, has 10 pieces → piece cost = 1 000.
        base_cost = float(medicine.cost_price or 0)
        if sell_unit != medicine.unit and unit_qty > 1:
            cost_per_sell_unit = base_cost / unit_qty
        else:
            cost_per_sell_unit = base_cost

        sale_item = SaleItem(
            id=str(uuid.uuid4()),
            sale_id=sale.id,
            medicine_id=item_data.medicine_id,
            quantity=item_data.quantity,
            sell_unit=sell_unit,
            unit_quantity=unit_qty if unit_qty > 1 else None,
            unit_price=item_data.unit_price,
            cost_price=cost_per_sell_unit,
            total_price=item_total,
        )
        t_db.add(sale_item)

        new_stock = max(0.0, current_stock - stock_deduction)
        medicine.stock_quantity = new_stock
        t_db.add(medicine)

        inv_log = InventoryLog(
            id=str(uuid.uuid4()),
            medicine_id=medicine.id,
            user_id=current_user.id,
            branch_id=medicine.branch_id,
            change_type="sale",
            quantity=stock_deduction,
            previous_stock=current_stock,
            new_stock=new_stock,
            reason=f"Sale {sale.sale_number} ({item_data.quantity} {sell_unit})",
        )
        t_db.add(inv_log)

    sale.total_amount = total - (payload.discount or 0)
    t_db.add(sale)
    await t_db.commit()
    await t_db.refresh(sale)

    # Fiskal chek yaratish
    pharmacy_obj = None
    if pharmacy_id:
        ph_res = await db.execute(select(Pharmacy).where(Pharmacy.id == pharmacy_id))
        pharmacy_obj = ph_res.scalar_one_or_none()

    receipt_items = [
        {
            "name": item_data.medicine_id,  # replaced below with name from t_db query
            "quantity": item_data.quantity,
            "sell_unit": item_data.sell_unit or "",
            "unit_price": float(item_data.unit_price),
            "total_price": float(item_data.unit_price * item_data.quantity),
        }
        for item_data in payload.items
    ]
    # Enrich item names from already-fetched medicines (re-query since t_db state committed)
    for item_data in payload.items:
        med_res2 = await t_db.execute(select(Medicine).where(Medicine.id == item_data.medicine_id))
        med2 = med_res2.scalar_one_or_none()
        if med2:
            for ri in receipt_items:
                if ri["name"] == item_data.medicine_id:
                    ri["name"] = med2.name
                    break

    receipt_number = f"CHK-{datetime.now().strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6].upper()}"
    receipt = FiscalReceipt(
        id=str(uuid.uuid4()),
        receipt_number=receipt_number,
        sale_id=sale.id,
        pharmacy_id=pharmacy_id,
        branch_id=branch_id,
        pharmacy_name=pharmacy_obj.name if pharmacy_obj else None,
        pharmacy_inn=pharmacy_obj.inn if pharmacy_obj else None,
        pharmacy_address=pharmacy_obj.address if pharmacy_obj else None,
        cashier_name=current_user.full_name,
        customer_name=payload.customer_name,
        payment_method=payload.payment_method,
        total_amount=float(sale.total_amount),
        items_json=json.dumps(receipt_items, ensure_ascii=False),
    )
    db.add(receipt)
    await db.commit()

    return {
        "id": sale.id,
        "sale_number": sale.sale_number,
        "total_amount": float(sale.total_amount),
        "receipt_id": receipt.id,
        "receipt_number": receipt.receipt_number,
    }


@router.get("/{sale_id}")
async def get_sale(
    sale_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Sale).where(Sale.id == sale_id))
    sale = result.scalar_one_or_none()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    _assert_sale_scope(sale, current_user, role_name)

    items_res = await t_db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id))
    items = items_res.scalars().all()
    return {
        "id": sale.id,
        "sale_number": sale.sale_number,
        "pharmacy_id": sale.pharmacy_id,
        "branch_id": sale.branch_id,
        "user_id": sale.user_id,
        "customer_name": sale.customer_name,
        "total_amount": float(sale.total_amount),
        "discount": float(sale.discount),
        "payment_method": sale.payment_method,
        "status": sale.status,
        "notes": sale.notes,
        "created_at": sale.created_at,
        "items": [
            {
                "id": item.id,
                "medicine_id": item.medicine_id,
                "quantity": item.quantity,
                "sell_unit": item.sell_unit,
                "unit_quantity": item.unit_quantity,
                "unit_price": float(item.unit_price),
                "cost_price": float(item.cost_price),
                "total_price": float(item.total_price),
                "created_at": item.created_at,
            }
            for item in items
        ],
    }


@router.patch("/{sale_id}/refund")
async def refund_sale(
    sale_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Sale).where(Sale.id == sale_id))
    sale = result.scalar_one_or_none()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    _assert_sale_scope(sale, current_user, role_name)
    if sale.status == "refunded":
        raise HTTPException(status_code=400, detail="Sale already refunded")

    items_res = await t_db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id))
    items = items_res.scalars().all()

    for item in items:
        med_result = await t_db.execute(select(Medicine).where(Medicine.id == item.medicine_id))
        medicine = med_result.scalar_one_or_none()
        if medicine:
            unit_qty = item.unit_quantity or medicine.unit_quantity or 1
            sell_unit = item.sell_unit or medicine.unit
            if sell_unit != medicine.unit and unit_qty > 1:
                refund_qty = item.quantity / unit_qty
            else:
                refund_qty = float(item.quantity)

            current_stock = float(medicine.stock_quantity)
            new_stock = current_stock + refund_qty
            medicine.stock_quantity = new_stock
            t_db.add(medicine)

            log = InventoryLog(
                id=str(uuid.uuid4()),
                medicine_id=medicine.id,
                user_id=current_user.id,
                branch_id=medicine.branch_id,
                change_type="in",
                quantity=refund_qty,
                previous_stock=current_stock,
                new_stock=new_stock,
                reason=f"Refund {sale.sale_number}",
            )
            t_db.add(log)

    sale.status = "refunded"
    t_db.add(sale)
    await t_db.commit()
    return {"message": "Sale refunded"}
