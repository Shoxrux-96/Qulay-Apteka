from pydantic import BaseModel
from typing import Optional, List


class RegionBase(BaseModel):
    name: str


class RegionCreate(RegionBase):
    pass


class RegionUpdate(BaseModel):
    name: Optional[str] = None


class RegionResponse(RegionBase):
    id: str
    model_config = {"from_attributes": True}


class DistrictBase(BaseModel):
    name: str
    region_id: str


class DistrictCreate(DistrictBase):
    pass


class DistrictUpdate(BaseModel):
    name: Optional[str] = None
    region_id: Optional[str] = None


class DistrictResponse(DistrictBase):
    id: str
    model_config = {"from_attributes": True}


class RegionWithDistricts(RegionResponse):
    districts: List[DistrictResponse] = []
