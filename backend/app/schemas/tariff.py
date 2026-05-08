from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime


class TariffPlanBase(BaseModel):
    name: str
    description: Optional[str] = None
    price: float = 0
    duration_days: int = 30
    max_branches: int = 1
    max_users: int = 5
    features: Any = {}


class TariffPlanCreate(TariffPlanBase):
    pass


class TariffPlanUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    duration_days: Optional[int] = None
    max_branches: Optional[int] = None
    max_users: Optional[int] = None
    features: Optional[Any] = None
    is_active: Optional[bool] = None


class TariffPlanResponse(TariffPlanBase):
    id: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}
