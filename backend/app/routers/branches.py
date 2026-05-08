import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from app.database import get_db
from app.models.branch import Branch
from app.schemas.branch import BranchCreate, BranchUpdate, BranchResponse
from app.core.deps import get_current_user, require_role
from app.models.user import User, UserRole

router = APIRouter(prefix="/branches", tags=["Branches"])


@router.get("", response_model=List[BranchResponse])
async def list_branches(
    pharmacy_id: Optional[str] = None,
    is_active: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=10000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    role_name = role_row.role if role_row else None

    query = select(Branch)

    if role_name == "owner":
        if pharmacy_id:
            query = query.where(Branch.pharmacy_id == pharmacy_id)
    elif role_name in ("admin", "pharmacist"):
        if not current_user.pharmacy_id:
            return []
        if pharmacy_id and pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
        query = query.where(Branch.pharmacy_id == current_user.pharmacy_id)
        if current_user.branch_id:
            query = query.where(Branch.id == current_user.branch_id)
    else:
        if pharmacy_id:
            query = query.where(Branch.pharmacy_id == pharmacy_id)
        elif current_user.pharmacy_id:
            query = query.where(Branch.pharmacy_id == current_user.pharmacy_id)
        else:
            return []

    if is_active is not None:
        query = query.where(Branch.is_active == is_active)
    result = await db.execute(query.offset(skip).limit(limit))
    return result.scalars().all()


@router.get("/my", response_model=BranchResponse)
async def get_my_branch(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not current_user.branch_id:
        raise HTTPException(status_code=404, detail="No branch assigned")
    result = await db.execute(select(Branch).where(Branch.id == current_user.branch_id))
    branch = result.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    return branch


@router.post("", response_model=BranchResponse, status_code=201)
async def create_branch(
    payload: BranchCreate,
    current_user: User = Depends(require_role("admin", "owner")),
    db: AsyncSession = Depends(get_db),
):
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    if role_row and role_row.role == "admin":
        if current_user.pharmacy_id and payload.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
    branch = Branch(id=str(uuid.uuid4()), **payload.model_dump())
    db.add(branch)
    await db.commit()
    await db.refresh(branch)
    return branch


@router.get("/{branch_id}", response_model=BranchResponse)
async def get_branch(
    branch_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Branch).where(Branch.id == branch_id))
    branch = result.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    return branch


@router.patch("/{branch_id}", response_model=BranchResponse)
async def update_branch(
    branch_id: str,
    payload: BranchUpdate,
    current_user: User = Depends(require_role("admin", "owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Branch).where(Branch.id == branch_id))
    branch = result.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    if role_row and role_row.role == "admin":
        if current_user.pharmacy_id and branch.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(branch, field, value)
    db.add(branch)
    await db.commit()
    await db.refresh(branch)
    return branch


@router.delete("/{branch_id}")
async def delete_branch(
    branch_id: str,
    current_user: User = Depends(require_role("admin", "owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Branch).where(Branch.id == branch_id))
    branch = result.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_row = role_res.scalar_one_or_none()
    if role_row and role_row.role == "admin":
        if current_user.pharmacy_id and branch.pharmacy_id != current_user.pharmacy_id:
            raise HTTPException(status_code=403, detail="Not enough permissions")
    await db.delete(branch)
    await db.commit()
    return {"message": "Branch deleted"}
