from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class CampaignCreate(BaseModel):
    title: str
    description: Optional[str] = None
    factory_id: Optional[str] = None
    product_id: Optional[str] = None
    campaign_type: str = "cashback"
    reward_value: float = 0
    reward_type: str = "percent"
    min_purchase_qty: int = 1
    start_date: datetime
    end_date: datetime

class CampaignUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    is_active: Optional[bool] = None

class CampaignResponse(BaseModel):
    id: str
    title: str
    description: Optional[str]
    factory_id: Optional[str]
    product_id: Optional[str]
    campaign_type: str
    reward_value: float
    reward_type: str
    min_purchase_qty: int
    start_date: datetime
    end_date: datetime
    status: str
    is_active: bool
    created_at: datetime
    participants_count: int = 0
    model_config = {"from_attributes": True}

class JoinCampaignRequest(BaseModel):
    pharmacy_id: Optional[str] = None
