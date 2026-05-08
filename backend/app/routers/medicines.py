import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_tenant_db_for_current_user
from app.database import get_db
from app.models.branch import Branch
from app.models.medicine import InventoryLog, Medicine
from app.models.pharmacy import Pharmacy
from app.models.user import User, UserRole
from app.schemas.medicine import (
    InventoryLogResponse,
    MedicineCreate,
    MedicineResponse,
    MedicineUpdate,
    StockAdjustRequest,
)

router = APIRouter(prefix="/medicines", tags=["Medicines"])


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


def _assert_medicine_scope(medicine: Medicine, current_user: User, role_name: Optional[str]) -> None:
    if role_name in ("owner", "admin"):
        return
    if current_user.pharmacy_id and medicine.pharmacy_id != current_user.pharmacy_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")
    if current_user.branch_id and medicine.branch_id != current_user.branch_id:
        raise HTTPException(status_code=403, detail="Not enough permissions")


@router.get("")
async def list_medicines(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    search: Optional[str] = None,
    category: Optional[str] = None,
    is_active: Optional[bool] = None,
    low_stock: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=100000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    query = select(Medicine)

    if is_active is not None:
        query = query.where(Medicine.is_active == is_active)
    elif role_name not in ("admin", "owner"):
        query = query.where(Medicine.is_active == True)

    if role_name in ("owner", "admin"):
        if pharmacy_id:
            query = query.where(Medicine.pharmacy_id == pharmacy_id)
        if branch_id:
            query = query.where(Medicine.branch_id == branch_id)
    elif role_name == "pharmacist":
        if not current_user.pharmacy_id:
            return []
        if pharmacy_id and pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        query = query.where(Medicine.pharmacy_id == current_user.pharmacy_id)
        if current_user.branch_id:
            if branch_id and branch_id != current_user.branch_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")
            query = query.where(Medicine.branch_id == current_user.branch_id)
        elif branch_id:
            query = query.where(Medicine.branch_id == branch_id)
    else:
        if pharmacy_id:
            query = query.where(Medicine.pharmacy_id == pharmacy_id)
        elif current_user.pharmacy_id:
            query = query.where(Medicine.pharmacy_id == current_user.pharmacy_id)

    if search:
        query = query.where(
            or_(
                Medicine.name.ilike(f"%{search}%"),
                Medicine.generic_name.ilike(f"%{search}%"),
                Medicine.barcode.ilike(f"%{search}%"),
            )
        )
    if category:
        query = query.where(Medicine.category == category)
    if low_stock:
        query = query.where(Medicine.stock_quantity <= Medicine.min_stock_level)

    result = await t_db.execute(query.offset(skip).limit(limit))
    medicines = result.scalars().all()

    pharmacy_ids = list({m.pharmacy_id for m in medicines if m.pharmacy_id})
    branch_ids = list({m.branch_id for m in medicines if m.branch_id})
    pharmacy_map: dict[str, str] = {}
    branch_map: dict[str, str] = {}

    if pharmacy_ids:
        pr = await db.execute(select(Pharmacy).where(Pharmacy.id.in_(pharmacy_ids)))
        for p in pr.scalars().all():
            pharmacy_map[p.id] = p.name
    if branch_ids:
        br = await db.execute(select(Branch).where(Branch.id.in_(branch_ids)))
        for b in br.scalars().all():
            branch_map[b.id] = b.name

    rows = []
    for m in medicines:
        rows.append(
            {
                "id": m.id,
                "name": m.name,
                "generic_name": m.generic_name,
                "description": m.description,
                "category": m.category,
                "manufacturer": m.manufacturer,
                "barcode": m.barcode,
                "price": float(m.price) if m.price else 0,
                "cost_price": float(m.cost_price) if m.cost_price else 0,
                "unit": m.unit,
                "unit_quantity": m.unit_quantity,
                "stock_quantity": float(m.stock_quantity) if m.stock_quantity else 0,
                "min_stock_level": float(m.min_stock_level) if m.min_stock_level else 0,
                "requires_prescription": m.requires_prescription,
                "expire_date": str(m.expire_date) if m.expire_date else None,
                "storage_temperature": m.storage_temperature,
                "storage_room": m.storage_room,
                "storage_shelf": m.storage_shelf,
                "storage_row": m.storage_row,
                "image_url": m.image_url,
                "is_active": m.is_active,
                "pharmacy_id": m.pharmacy_id,
                "pharmacy_name": pharmacy_map.get(m.pharmacy_id or "", "—"),
                "branch_id": m.branch_id,
                "branch_name": branch_map.get(m.branch_id or "", "—"),
                "created_at": m.created_at,
                "updated_at": m.updated_at,
            }
        )
    return rows


@router.post("", response_model=MedicineResponse, status_code=201)
async def create_medicine(
    payload: MedicineCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    data = payload.model_dump()

    if role_name == "pharmacist":
        if not current_user.pharmacy_id:
            raise HTTPException(status_code=400, detail="User is not assigned to a pharmacy")
        data["pharmacy_id"] = current_user.pharmacy_id
        if current_user.branch_id:
            data["branch_id"] = current_user.branch_id
    elif role_name == "admin" and current_user.pharmacy_id:
        # Pharmacy-assigned admin: lock to their pharmacy
        data["pharmacy_id"] = current_user.pharmacy_id
        if current_user.branch_id:
            data["branch_id"] = current_user.branch_id
    else:
        # Super admin (owner or admin without pharmacy): use payload pharmacy_id
        if not data.get("pharmacy_id"):
            data["pharmacy_id"] = current_user.pharmacy_id
        if current_user.branch_id and data.get("branch_id") and data["branch_id"] != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")

    if not data.get("pharmacy_id"):
        raise HTTPException(status_code=400, detail="pharmacy_id is required")

    await _assert_branch_in_pharmacy(data.get("branch_id"), data.get("pharmacy_id"), db)

    medicine = Medicine(id=str(uuid.uuid4()), **data)
    t_db.add(medicine)
    await t_db.flush()

    if payload.stock_quantity > 0:
        log = InventoryLog(
            id=str(uuid.uuid4()),
            medicine_id=medicine.id,
            user_id=current_user.id,
            branch_id=medicine.branch_id,
            change_type="in",
            quantity=payload.stock_quantity,
            previous_stock=0,
            new_stock=payload.stock_quantity,
            reason="Initial stock",
        )
        t_db.add(log)

    await t_db.commit()
    await t_db.refresh(medicine)
    return medicine


@router.get("/logs")
async def get_all_inventory_logs(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    query = (
        select(InventoryLog)
        .join(Medicine, InventoryLog.medicine_id == Medicine.id)
        .order_by(InventoryLog.created_at.desc())
    )

    if role_name in ("owner", "admin"):
        if pharmacy_id:
            query = query.where(Medicine.pharmacy_id == pharmacy_id)
        if branch_id:
            query = query.where(Medicine.branch_id == branch_id)
    elif role_name == "pharmacist":
        if not current_user.pharmacy_id:
            return []
        if pharmacy_id and pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        query = query.where(Medicine.pharmacy_id == current_user.pharmacy_id)
        if current_user.branch_id:
            if branch_id and branch_id != current_user.branch_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")
            query = query.where(Medicine.branch_id == current_user.branch_id)
        elif branch_id:
            query = query.where(Medicine.branch_id == branch_id)
    else:
        if current_user.pharmacy_id:
            query = query.where(Medicine.pharmacy_id == current_user.pharmacy_id)
        if current_user.branch_id:
            query = query.where(Medicine.branch_id == current_user.branch_id)

    result = await t_db.execute(query.offset(skip).limit(limit))
    logs = result.scalars().all()
    return [
        {
            "id": l.id,
            "medicine_id": l.medicine_id,
            "user_id": l.user_id,
            "branch_id": l.branch_id,
            "change_type": l.change_type,
            "quantity": float(l.quantity),
            "previous_stock": float(l.previous_stock),
            "new_stock": float(l.new_stock),
            "reason": l.reason,
            "created_at": l.created_at,
        }
        for l in logs
    ]


@router.get("/barcode/{barcode}", response_model=MedicineResponse)
async def get_by_barcode(
    barcode: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    query = select(Medicine).where(Medicine.barcode == barcode)
    if role_name != "owner":
        if current_user.pharmacy_id:
            query = query.where(Medicine.pharmacy_id == current_user.pharmacy_id)
        if current_user.branch_id:
            query = query.where(Medicine.branch_id == current_user.branch_id)
    result = await t_db.execute(query)
    medicine = result.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    return medicine


@router.get("/{medicine_id}", response_model=MedicineResponse)
async def get_medicine(
    medicine_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Medicine).where(Medicine.id == medicine_id))
    medicine = result.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    _assert_medicine_scope(medicine, current_user, role_name)
    return medicine


@router.patch("/{medicine_id}", response_model=MedicineResponse)
async def update_medicine(
    medicine_id: str,
    payload: MedicineUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Medicine).where(Medicine.id == medicine_id))
    medicine = result.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")

    _assert_medicine_scope(medicine, current_user, role_name)
    old_stock = float(medicine.stock_quantity)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(medicine, field, value)

    if payload.stock_quantity is not None and payload.stock_quantity != old_stock:
        log = InventoryLog(
            id=str(uuid.uuid4()),
            medicine_id=medicine.id,
            user_id=current_user.id,
            branch_id=medicine.branch_id,
            change_type="adjust",
            quantity=abs(payload.stock_quantity - old_stock),
            previous_stock=old_stock,
            new_stock=payload.stock_quantity,
            reason="Manual adjustment",
        )
        t_db.add(log)

    t_db.add(medicine)
    await t_db.commit()
    await t_db.refresh(medicine)
    return medicine


@router.post("/adjust-stock", response_model=MedicineResponse)
async def adjust_stock(
    payload: StockAdjustRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Medicine).where(Medicine.id == payload.medicine_id))
    medicine = result.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")

    _assert_medicine_scope(medicine, current_user, role_name)
    old_stock = float(medicine.stock_quantity)

    if payload.change_type == "out":
        if old_stock < payload.quantity:
            raise HTTPException(status_code=400, detail="Insufficient stock")
        medicine.stock_quantity = old_stock - payload.quantity
    elif payload.change_type == "in":
        medicine.stock_quantity = old_stock + payload.quantity
    else:
        medicine.stock_quantity = payload.quantity

    log = InventoryLog(
        id=str(uuid.uuid4()),
        medicine_id=medicine.id,
        user_id=current_user.id,
        branch_id=medicine.branch_id,
        change_type=payload.change_type,
        quantity=payload.quantity,
        previous_stock=old_stock,
        new_stock=medicine.stock_quantity,
        reason=payload.reason,
    )
    t_db.add(log)
    t_db.add(medicine)
    await t_db.commit()
    await t_db.refresh(medicine)
    return medicine


@router.get("/{medicine_id}/logs", response_model=List[InventoryLogResponse])
async def get_inventory_logs(
    medicine_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    med_res = await t_db.execute(select(Medicine).where(Medicine.id == medicine_id))
    medicine = med_res.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    _assert_medicine_scope(medicine, current_user, role_name)

    result = await t_db.execute(
        select(InventoryLog)
        .where(InventoryLog.medicine_id == medicine_id)
        .order_by(InventoryLog.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    return result.scalars().all()


@router.delete("/{medicine_id}")
async def delete_medicine(
    medicine_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    t_db: AsyncSession = Depends(get_tenant_db_for_current_user),
):
    role_name = await _get_role_name(current_user.id, db)
    result = await t_db.execute(select(Medicine).where(Medicine.id == medicine_id))
    medicine = result.scalar_one_or_none()
    if not medicine:
        raise HTTPException(status_code=404, detail="Medicine not found")
    _assert_medicine_scope(medicine, current_user, role_name)
    medicine.is_active = False
    t_db.add(medicine)
    await t_db.commit()
    return {"message": "Medicine deactivated"}
