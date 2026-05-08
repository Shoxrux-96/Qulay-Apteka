import uuid
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List, Optional
from app.database import get_db
from app.models.campaign import Campaign, CampaignParticipant
from app.schemas.campaign import CampaignCreate, CampaignUpdate, CampaignResponse, JoinCampaignRequest
from app.core.deps import get_current_user
from app.models.user import User

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])

@router.get("", response_model=List[CampaignResponse])
async def list_campaigns(
    factory_id: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=10000),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = select(Campaign).where(Campaign.is_active == True)
    if factory_id:
        query = query.where(Campaign.factory_id == factory_id)
    elif current_user.factory_id:
        query = query.where(Campaign.factory_id == current_user.factory_id)
    if status:
        query = query.where(Campaign.status == status)
    query = query.order_by(Campaign.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    campaigns = result.scalars().all()

    response = []
    for c in campaigns:
        cnt = await db.execute(select(func.count(CampaignParticipant.id)).where(CampaignParticipant.campaign_id == c.id))
        response.append({**{col: getattr(c, col) for col in ["id","title","description","factory_id","product_id","campaign_type","reward_value","reward_type","min_purchase_qty","start_date","end_date","status","is_active","created_at"]}, "reward_value": float(c.reward_value), "participants_count": cnt.scalar() or 0})
    return response

@router.post("", status_code=201)
async def create_campaign(
    payload: CampaignCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    data = payload.model_dump()
    if not data.get("factory_id") and current_user.factory_id:
        data["factory_id"] = current_user.factory_id
    c = Campaign(id=str(uuid.uuid4()), **data)
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return {"id": c.id, "title": c.title, "status": c.status}

@router.patch("/{campaign_id}")
async def update_campaign(
    campaign_id: str,
    payload: CampaignUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Campaign).where(Campaign.id == campaign_id))
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.add(c)
    await db.commit()
    return {"message": "Updated"}

@router.post("/{campaign_id}/join", status_code=201)
async def join_campaign(
    campaign_id: str,
    payload: JoinCampaignRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Campaign).where(Campaign.id == campaign_id))
    c = result.scalar_one_or_none()
    if not c or c.status != "active":
        raise HTTPException(status_code=400, detail="Campaign not active")
    pharmacy_id = payload.pharmacy_id or current_user.pharmacy_id
    existing = await db.execute(select(CampaignParticipant).where(CampaignParticipant.campaign_id == campaign_id, CampaignParticipant.pharmacy_id == pharmacy_id))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Already joined")
    p = CampaignParticipant(id=str(uuid.uuid4()), campaign_id=campaign_id, pharmacy_id=pharmacy_id)
    db.add(p)
    await db.commit()
    return {"message": "Joined", "id": p.id}

@router.get("/{campaign_id}/participants")
async def list_participants(
    campaign_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(CampaignParticipant).where(CampaignParticipant.campaign_id == campaign_id))
    return result.scalars().all()
