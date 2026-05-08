from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class SaleItemCreate(BaseModel):
    medicine_id: str
    quantity: int           # sell_unit da miqdor (dona yoki pachka)
    unit_price: float
    sell_unit: Optional[str] = None       # sotish birligi ("dona", "pachka", ...)
    unit_quantity: Optional[int] = None   # 1 pachka = nechta dona


class SaleItemResponse(BaseModel):
    id: str
    medicine_id: str
    quantity: int
    sell_unit: Optional[str] = None
    unit_quantity: Optional[int] = None
    unit_price: float
    total_price: float
    created_at: datetime
    model_config = {"from_attributes": True}


class SaleCreate(BaseModel):
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    customer_name: Optional[str] = None
    payment_method: Optional[str] = "cash"
    discount: float = 0
    notes: Optional[str] = None
    items: List[SaleItemCreate]


class SaleUpdate(BaseModel):
    customer_name: Optional[str] = None
    payment_method: Optional[str] = None
    discount: Optional[float] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class SaleResponse(BaseModel):
    id: str
    sale_number: str
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    user_id: str
    customer_name: Optional[str] = None
    total_amount: float
    discount: float
    payment_method: Optional[str] = None
    status: str
    notes: Optional[str] = None
    created_at: datetime
    items: List[SaleItemResponse] = []
    model_config = {"from_attributes": True}
