import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.database import get_db
from app.models.branch import Branch
from app.models.user import User, UserRole
from app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse, RefreshRequest, ChangePasswordRequest
from app.core.security import verify_password, get_password_hash, create_access_token, create_refresh_token, decode_token
from app.core.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Auth"])
# Auth endpointlar uchun IP-based limit (login/register spam va brute-force)
limiter = Limiter(key_func=get_remote_address)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register(request: Request, payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    if payload.branch_id:
        if not payload.pharmacy_id:
            raise HTTPException(status_code=400, detail="branch_id requires pharmacy_id")
        branch_res = await db.execute(select(Branch).where(Branch.id == payload.branch_id))
        branch = branch_res.scalar_one_or_none()
        if not branch:
            raise HTTPException(status_code=400, detail="Branch not found")
        if branch.pharmacy_id != payload.pharmacy_id:
            raise HTTPException(status_code=400, detail="Branch does not belong to pharmacy")

    user = User(
        id=str(uuid.uuid4()),
        email=payload.email,
        full_name=payload.full_name,
        phone=payload.phone,
        hashed_password=get_password_hash(payload.password),
        pharmacy_id=payload.pharmacy_id,
        branch_id=payload.branch_id,
        factory_id=payload.factory_id,
    )
    db.add(user)
    await db.flush()

    user_role = UserRole(
        id=str(uuid.uuid4()),
        user_id=user.id,
        role=payload.role,
    )
    db.add(user_role)
    await db.commit()
    await db.refresh(user)

    token_data = {"sub": user.id}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        token_type="bearer",
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=payload.role,
        branch_id=user.branch_id,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(request: Request, payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Account is disabled")

    role_result = await db.execute(select(UserRole).where(UserRole.user_id == user.id))
    user_role = role_result.scalar_one_or_none()

    token_data = {"sub": user.id}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        token_type="bearer",
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user_role.role if user_role else None,
        branch_id=user.branch_id,
    )


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("20/minute")
async def refresh_token(request: Request, payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if decoded is None or decoded.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    user_id = decoded.get("sub")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    role_result = await db.execute(select(UserRole).where(UserRole.user_id == user.id))
    user_role = role_result.scalar_one_or_none()

    token_data = {"sub": user.id}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        token_type="bearer",
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user_role.role if user_role else None,
        branch_id=user.branch_id,
    )


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    role_result = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    user_role = role_result.scalar_one_or_none()
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "phone": current_user.phone,
        "pharmacy_id": current_user.pharmacy_id,
        "branch_id": current_user.branch_id,
        "factory_id": current_user.factory_id,
        "is_active": current_user.is_active,
        "role": user_role.role if user_role else None,
        "created_at": current_user.created_at,
    }


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not verify_password(payload.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Old password is incorrect")
    current_user.hashed_password = get_password_hash(payload.new_password)
    db.add(current_user)
    await db.commit()
    return {"message": "Password changed successfully"}
