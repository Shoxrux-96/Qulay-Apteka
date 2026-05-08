from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    phone: Optional[str] = None
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    factory_id: Optional[str] = None


class UserCreate(UserBase):
    password: str
    role: str = "pharmacist"


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    factory_id: Optional[str] = None
    password: Optional[str] = None
    is_active: Optional[bool] = None


class UserResponse(UserBase):
    id: str
    is_active: bool
    role: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UserRoleUpdate(BaseModel):
    role: str
