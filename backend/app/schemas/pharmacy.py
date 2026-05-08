from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class PharmacyBase(BaseModel):
    name: str
    inn: Optional[str] = None
    license: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    director_name: Optional[str] = None
    director_phone: Optional[str] = None
    region_id: Optional[str] = None
    district_id: Optional[str] = None
    region_name: Optional[str] = None
    district_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    payment_code: Optional[str] = None
    tariff_plan_id: Optional[str] = None


class PharmacyCreate(PharmacyBase):
    pass


class PharmacyUpdate(BaseModel):
    name: Optional[str] = None
    inn: Optional[str] = None
    license: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    director_name: Optional[str] = None
    director_phone: Optional[str] = None
    region_id: Optional[str] = None
    district_id: Optional[str] = None
    region_name: Optional[str] = None
    district_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_active: Optional[bool] = None
    payment_code: Optional[str] = None
    tariff_plan_id: Optional[str] = None
    subscription_start: Optional[datetime] = None
    subscription_end: Optional[datetime] = None


class PharmacyResponse(PharmacyBase):
    id: str
    is_active: bool
    subscription_start: Optional[datetime] = None
    subscription_end: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class SubscriptionUpdate(BaseModel):
    tariff_plan_id: str
    subscription_start: datetime
    subscription_end: datetime
