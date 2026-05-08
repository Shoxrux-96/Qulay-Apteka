import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from app.database import get_db
from app.models.region import Region, District
from app.schemas.region import RegionCreate, RegionUpdate, RegionResponse, DistrictCreate, DistrictUpdate, DistrictResponse, RegionWithDistricts
from app.core.deps import get_current_user, require_role
from app.models.user import User

router = APIRouter(prefix="/regions", tags=["Regions"])


@router.get("", response_model=List[RegionWithDistricts])
async def list_regions(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Region))
    regions = result.scalars().all()
    response = []
    for region in regions:
        dist_res = await db.execute(select(District).where(District.region_id == region.id))
        districts = dist_res.scalars().all()
        response.append(RegionWithDistricts(
            id=region.id,
            name=region.name,
            districts=[DistrictResponse(id=d.id, name=d.name, region_id=d.region_id) for d in districts],
        ))
    return response


@router.post("", response_model=RegionResponse, status_code=201)
async def create_region(
    payload: RegionCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    region = Region(id=str(uuid.uuid4()), name=payload.name)
    db.add(region)
    await db.commit()
    await db.refresh(region)
    return region


@router.patch("/{region_id}", response_model=RegionResponse)
async def update_region(
    region_id: str,
    payload: RegionUpdate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Region).where(Region.id == region_id))
    region = result.scalar_one_or_none()
    if not region:
        raise HTTPException(status_code=404, detail="Region not found")
    if payload.name:
        region.name = payload.name
    db.add(region)
    await db.commit()
    await db.refresh(region)
    return region


@router.delete("/{region_id}")
async def delete_region(
    region_id: str,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Region).where(Region.id == region_id))
    region = result.scalar_one_or_none()
    if not region:
        raise HTTPException(status_code=404, detail="Region not found")
    await db.delete(region)
    await db.commit()
    return {"message": "Deleted"}


# Districts
@router.get("/{region_id}/districts", response_model=List[DistrictResponse])
async def list_districts(region_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(District).where(District.region_id == region_id))
    return result.scalars().all()


@router.post("/districts", response_model=DistrictResponse, status_code=201)
async def create_district(
    payload: DistrictCreate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    district = District(id=str(uuid.uuid4()), name=payload.name, region_id=payload.region_id)
    db.add(district)
    await db.commit()
    await db.refresh(district)
    return district


@router.patch("/districts/{district_id}", response_model=DistrictResponse)
async def update_district(
    district_id: str,
    payload: DistrictUpdate,
    current_user: User = Depends(require_role("owner")),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(District).where(District.id == district_id))
    district = result.scalar_one_or_none()
    if not district:
        raise HTTPException(status_code=404, detail="District not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(district, field, value)
    db.add(district)
    await db.commit()
    await db.refresh(district)
    return district
