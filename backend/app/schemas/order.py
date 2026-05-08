from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class OrderItemCreate(BaseModel):
    product_id: str
    quantity: int
    unit_price: float


class OrderItemResponse(BaseModel):
    id: str
    order_id: str
    product_id: str
    product_name: Optional[str] = None
    product_unit: Optional[str] = None
    quantity: int
    unit_price: float
    total_price: float
    created_at: datetime
    model_config = {"from_attributes": True}


class OrderCreate(BaseModel):
    pharmacy_id: Optional[str] = None
    notes: Optional[str] = None
    items: List[OrderItemCreate]


class OrderUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None


class OrderResponse(BaseModel):
    id: str
    order_number: str
    pharmacy_id: Optional[str] = None
    pharmacy_name: Optional[str] = None
    factory_name: Optional[str] = None
    user_id: str
    status: str
    total_amount: float
    commission_percent: Optional[float] = None
    commission_amount: Optional[float] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    items: List[OrderItemResponse] = []
    model_config = {"from_attributes": True}
