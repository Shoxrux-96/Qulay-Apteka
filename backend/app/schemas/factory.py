from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class FactoryBase(BaseModel):
    name: str
    type: str = "manufacturer"
    inn: Optional[str] = None
    license: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    director_name: Optional[str] = None
    manufacturer_mark: Optional[str] = None
    country: Optional[str] = None
    region_id: Optional[str] = None
    district_id: Optional[str] = None
    region_name: Optional[str] = None
    district_name: Optional[str] = None
    tariff_plan_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class FactoryCreate(FactoryBase):
    pass


class FactoryUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    inn: Optional[str] = None
    license: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    director_name: Optional[str] = None
    manufacturer_mark: Optional[str] = None
    country: Optional[str] = None
    region_id: Optional[str] = None
    district_id: Optional[str] = None
    region_name: Optional[str] = None
    district_name: Optional[str] = None
    tariff_plan_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_active: Optional[bool] = None


class FactoryResponse(FactoryBase):
    id: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}
