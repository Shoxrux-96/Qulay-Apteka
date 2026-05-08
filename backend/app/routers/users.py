import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, require_role
from app.core.security import get_password_hash
from app.database import get_db
from app.models.branch import Branch
from app.models.user import User, UserRole
from app.schemas.user import UserCreate, UserResponse, UserRoleUpdate, UserUpdate

router = APIRouter(prefix="/users", tags=["Users"])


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
        raise HTTPException(status_code=400, detail="branch_id set but pharmacy_id is missing")
    branch_res = await db.execute(select(Branch).where(Branch.id == branch_id))
    branch = branch_res.scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=400, detail="Branch not found")
    if branch.pharmacy_id != pharmacy_id:
        raise HTTPException(status_code=400, detail="Branch does not belong to the selected pharmacy")


def _pharmacy_scope_ok(current_user: User, target_user: User) -> bool:
    if not current_user.pharmacy_id:
        return False
    if target_user.pharmacy_id != current_user.pharmacy_id:
        return False
    if current_user.branch_id and target_user.branch_id != current_user.branch_id:
        return False
    return True


def _factory_scope_ok(current_user: User, target_user: User) -> bool:
    return bool(current_user.factory_id and target_user.factory_id == current_user.factory_id)


async def _check_user_access(
    current_user: User,
    target_user: User,
    db: AsyncSession,
    *,
    write: bool,
) -> str:
    role_name = await _get_role_name(current_user.id, db)
    if role_name == "owner":
        return role_name
    if role_name == "factory_owner":
        if not _factory_scope_ok(current_user, target_user):
            raise HTTPException(status_code=403, detail="Not enough permissions")
        return role_name
    if role_name in ("admin", "pharmacist"):
        if not _pharmacy_scope_ok(current_user, target_user):
            raise HTTPException(status_code=403, detail="Not enough permissions")
        if write and role_name != "admin":
            raise HTTPException(status_code=403, detail="Not enough permissions")
        return role_name
    raise HTTPException(status_code=403, detail="Not enough permissions")


def _user_to_dict(user: User, role: Optional[str]) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "pharmacy_id": user.pharmacy_id,
        "branch_id": user.branch_id,
        "factory_id": user.factory_id,
        "is_active": user.is_active,
        "role": role,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
    }


@router.get("", response_model=List[UserResponse])
async def list_users(
    pharmacy_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    factory_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=10000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        role_name = await _get_role_name(current_user.id, db)
        query = select(User)

        if role_name == "owner":
            if pharmacy_id:
                query = query.where(User.pharmacy_id == pharmacy_id)
            if branch_id:
                query = query.where(User.branch_id == branch_id)
            if factory_id:
                query = query.where(User.factory_id == factory_id)
        elif role_name == "factory_owner":
            if not current_user.factory_id:
                return []
            query = query.where(User.factory_id == current_user.factory_id)
        elif role_name in ("admin", "pharmacist"):
            if not current_user.pharmacy_id:
                return []
            if pharmacy_id and pharmacy_id != current_user.pharmacy_id:
                raise HTTPException(status_code=403, detail="Not enough permissions")
            query = query.where(User.pharmacy_id == current_user.pharmacy_id)
            if current_user.branch_id:
                if branch_id and branch_id != current_user.branch_id:
                    raise HTTPException(status_code=403, detail="Not enough permissions")
                query = query.where(User.branch_id == current_user.branch_id)
            elif branch_id:
                query = query.where(User.branch_id == branch_id)
        else:
            raise HTTPException(status_code=403, detail="Not enough permissions")

        query = query.offset(skip).limit(limit)
        result = await db.execute(query)
        users = result.scalars().all()

        user_ids = [u.id for u in users]
        roles_map: dict[str, str] = {}
        if user_ids:
            roles_res = await db.execute(select(UserRole).where(UserRole.user_id.in_(user_ids)))
            for role_row in roles_res.scalars().all():
                roles_map[role_row.user_id] = role_row.role

        # Convert to response models
        result = []
        for user in users:
            result.append(UserResponse(
                id=user.id,
                email=user.email,
                full_name=user.full_name,
                phone=user.phone,
                pharmacy_id=user.pharmacy_id,
                branch_id=user.branch_id,
                factory_id=user.factory_id,
                is_active=user.is_active,
                role=roles_map.get(user.id),
                created_at=user.created_at,
                updated_at=user.updated_at,
            ))
        return result
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"ERROR in list_users: {str(e)}", flush=True)
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("", status_code=201)
async def create_user(
    payload: UserCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    role_name = await _get_role_name(current_user.id, db)
    if role_name not in ("owner", "admin", "factory_owner"):
        raise HTTPException(status_code=403, detail="Not enough permissions")

    result = await db.execute(select(User).where(User.email == payload.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    target_role = payload.role
    pharmacy_id = payload.pharmacy_id
    branch_id = payload.branch_id
    factory_id = payload.factory_id

    if role_name == "owner":
        pass
    elif role_name == "factory_owner":
        if target_role != "factory_owner":
            raise HTTPException(status_code=403, detail="Factory owner can create only factory users")
        factory_id = current_user.factory_id
        pharmacy_id = None
        branch_id = None
    elif role_name == "admin":
        if target_role not in ("admin", "pharmacist"):
            raise HTTPException(status_code=403, detail="Admin can create only pharmacy users")
        if not current_user.pharmacy_id:
            raise HTTPException(status_code=400, detail="Admin is not assigned to a pharmacy")
        pharmacy_id = current_user.pharmacy_id
        factory_id = None
        if current_user.branch_id:
            branch_id = current_user.branch_id

    await _assert_branch_in_pharmacy(branch_id, pharmacy_id, db)

    user = User(
        id=str(uuid.uuid4()),
        email=payload.email,
        full_name=payload.full_name,
        phone=payload.phone,
        hashed_password=get_password_hash(payload.password),
        pharmacy_id=pharmacy_id,
        branch_id=branch_id,
        factory_id=factory_id,
    )
    db.add(user)
    await db.flush()

    user_role = UserRole(id=str(uuid.uuid4()), user_id=user.id, role=target_role)
    db.add(user_role)
    await db.commit()
    await db.refresh(user)
    return _user_to_dict(user, target_role)


@router.get("/{user_id}")
async def get_user(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await _check_user_access(current_user, user, db, write=False)
    role = await _get_role_name(user.id, db)
    return _user_to_dict(user, role)


@router.patch("/{user_id}")
async def update_user(
    user_id: str,
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    caller_role = await _check_user_access(current_user, user, db, write=True)
    updates = payload.model_dump(exclude_unset=True)

    if caller_role == "admin":
        updates["pharmacy_id"] = current_user.pharmacy_id
        updates.pop("factory_id", None)
        if current_user.branch_id:
            updates["branch_id"] = current_user.branch_id
    elif caller_role == "factory_owner":
        updates["factory_id"] = current_user.factory_id
        updates["pharmacy_id"] = None
        updates["branch_id"] = None

    target_pharmacy_id = updates.get("pharmacy_id", user.pharmacy_id)
    target_branch_id = updates.get("branch_id", user.branch_id)
    await _assert_branch_in_pharmacy(target_branch_id, target_pharmacy_id, db)

    new_password = updates.pop("password", None)
    if new_password:
        user.hashed_password = get_password_hash(new_password)

    for field, value in updates.items():
        setattr(user, field, value)
    db.add(user)
    await db.commit()
    return {"message": "User updated"}


@router.patch("/{user_id}/role")
async def update_user_role(
    user_id: str,
    payload: UserRoleUpdate,
    current_user: User = Depends(require_role("admin", "owner")),
    db: AsyncSession = Depends(get_db),
):
    target_user_res = await db.execute(select(User).where(User.id == user_id))
    target_user = target_user_res.scalar_one_or_none()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    caller_role = await _check_user_access(current_user, target_user, db, write=True)
    if caller_role == "admin" and payload.role not in ("admin", "pharmacist"):
        raise HTTPException(status_code=403, detail="Admin can assign only pharmacy roles")

    role_res = await db.execute(select(UserRole).where(UserRole.user_id == user_id))
    user_role = role_res.scalar_one_or_none()
    if not user_role:
        raise HTTPException(status_code=404, detail="User role not found")
    user_role.role = payload.role
    db.add(user_role)
    await db.commit()
    return {"message": "Role updated"}


@router.delete("/{user_id}")
async def delete_user(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await _check_user_access(current_user, user, db, write=True)
    await db.delete(user)
    await db.commit()
    return {"message": "User deleted"}
