from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from app.database import get_db
from app.models.notification import Notification
from app.models.user import User, UserRole
from app.core.deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
async def list_notifications(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Current user's pharmacy or factory notifications."""
    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_obj = role_res.scalar_one_or_none()
    role_str = role_obj.role if role_obj else None

    query = select(Notification)

    if role_str == "owner" or role_str == "admin":
        # Owner/admin sees all notifications
        pass
    elif current_user.pharmacy_id:
        query = query.where(
            Notification.target_type == "pharmacy",
            Notification.target_id == current_user.pharmacy_id,
        )
    elif current_user.factory_id:
        query = query.where(
            Notification.target_type == "factory",
            Notification.target_id == current_user.factory_id,
        )
    else:
        return []

    if unread_only:
        query = query.where(Notification.is_read == False)

    query = query.order_by(Notification.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    notifs = result.scalars().all()

    return [
        {
            "id": n.id,
            "target_type": n.target_type,
            "target_id": n.target_id,
            "title": n.title,
            "message": n.message,
            "notif_type": n.notif_type,
            "is_read": n.is_read,
            "created_at": n.created_at,
        }
        for n in notifs
    ]


@router.get("/unread-count")
async def unread_count(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return count of unread notifications for the current user's entity."""
    from sqlalchemy import func

    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_obj = role_res.scalar_one_or_none()
    role_str = role_obj.role if role_obj else None

    q = select(func.count()).select_from(Notification).where(Notification.is_read == False)

    if role_str == "owner" or role_str == "admin":
        pass
    elif current_user.pharmacy_id:
        q = q.where(
            Notification.target_type == "pharmacy",
            Notification.target_id == current_user.pharmacy_id,
        )
    elif current_user.factory_id:
        q = q.where(
            Notification.target_type == "factory",
            Notification.target_id == current_user.factory_id,
        )
    else:
        return {"count": 0}

    count = (await db.execute(q)).scalar_one()
    return {"count": count}


@router.patch("/{notification_id}/read")
async def mark_as_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Notification).where(Notification.id == notification_id))
    notif = result.scalar_one_or_none()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = True
    db.add(notif)
    await db.commit()
    return {"ok": True}


@router.patch("/read-all")
async def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark all notifications for the current user's entity as read."""
    from sqlalchemy import update

    role_res = await db.execute(select(UserRole).where(UserRole.user_id == current_user.id))
    role_obj = role_res.scalar_one_or_none()
    role_str = role_obj.role if role_obj else None

    stmt = update(Notification).where(Notification.is_read == False)

    if role_str not in ("owner", "admin"):
        if current_user.pharmacy_id:
            stmt = stmt.where(
                Notification.target_type == "pharmacy",
                Notification.target_id == current_user.pharmacy_id,
            )
        elif current_user.factory_id:
            stmt = stmt.where(
                Notification.target_type == "factory",
                Notification.target_id == current_user.factory_id,
            )
        else:
            return {"ok": True}

    await db.execute(stmt)
    await db.commit()
    return {"ok": True}
