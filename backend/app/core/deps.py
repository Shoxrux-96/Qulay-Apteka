from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from app.database import get_db, get_tenant_db
from app.core.security import decode_token
from app.models.user import User, UserRole
from app.models.factory import Factory
from app.models.pharmacy import Pharmacy

bearer_scheme = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(credentials.credentials)
    if payload is None or payload.get("type") != "access":
        raise credentials_exception

    user_id: str = payload.get("sub")
    if user_id is None:
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise credentials_exception

    # Check if the user's pharmacy or factory is blocked
    if getattr(user, "pharmacy_id", None):
        ph_res = await db.execute(select(Pharmacy).where(Pharmacy.id == user.pharmacy_id))
        ph = ph_res.scalar_one_or_none()
        if ph and getattr(ph, "is_blocked", False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="blocked",
            )
    elif getattr(user, "factory_id", None):
        fc_res = await db.execute(select(Factory).where(Factory.id == user.factory_id))
        fc = fc_res.scalar_one_or_none()
        if fc and getattr(fc, "is_blocked", False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="blocked",
            )

    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user


def require_role(*roles: str):
    async def role_checker(
        current_user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        result = await db.execute(
            select(UserRole).where(UserRole.user_id == current_user.id)
        )
        user_role = result.scalar_one_or_none()
        if user_role is None or user_role.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not enough permissions",
            )
        return current_user

    return role_checker


async def get_optional_user(
    db: AsyncSession = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(
        HTTPBearer(auto_error=False)
    ),
) -> Optional[User]:
    if credentials is None:
        return None
    payload = decode_token(credentials.credentials)
    if payload is None:
        return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def get_tenant_db_for_current_user(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Resolve the tenant DB URL based on the current user's factory or pharmacy
    association and yield an AsyncSession bound to that tenant DB. If no
    tenant DB URL is configured, fall back to the central application DB.
    """
    tenant_db_url = None
    if getattr(current_user, "factory_id", None):
        result = await db.execute(select(Factory).where(Factory.id == current_user.factory_id))
        factory = result.scalar_one_or_none()
        if factory and getattr(factory, "tenant_db_url", None):
            tenant_db_url = factory.tenant_db_url
    elif getattr(current_user, "pharmacy_id", None):
        result = await db.execute(select(Pharmacy).where(Pharmacy.id == current_user.pharmacy_id))
        pharmacy = result.scalar_one_or_none()
        if pharmacy and getattr(pharmacy, "tenant_db_url", None):
            tenant_db_url = pharmacy.tenant_db_url

    async for session in get_tenant_db(tenant_db_url):
        yield session
