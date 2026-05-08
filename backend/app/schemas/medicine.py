from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date


class MedicineBase(BaseModel):
    name: str
    generic_name: Optional[str] = None
    barcode: Optional[str] = None
    category: Optional[str] = None
    manufacturer: Optional[str] = None
    description: Optional[str] = None
    unit: str = "dona"
    unit_quantity: Optional[int] = None
    price: float = 0
    cost_price: float = 0
    min_stock_level: int = 10
    expire_date: Optional[date] = None
    storage_temperature: Optional[str] = None
    storage_room: Optional[str] = None
    storage_shelf: Optional[str] = None
    storage_row: Optional[str] = None
    image_url: Optional[str] = None
    requires_prescription: bool = False
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None


class MedicineCreate(MedicineBase):
    stock_quantity: float = 0


class MedicineUpdate(BaseModel):
    name: Optional[str] = None
    generic_name: Optional[str] = None
    barcode: Optional[str] = None
    category: Optional[str] = None
    manufacturer: Optional[str] = None
    description: Optional[str] = None
    unit: Optional[str] = None
    unit_quantity: Optional[int] = None
    price: Optional[float] = None
    cost_price: Optional[float] = None
    stock_quantity: Optional[float] = None
    min_stock_level: Optional[float] = None
    expire_date: Optional[date] = None
    storage_temperature: Optional[str] = None
    storage_room: Optional[str] = None
    storage_shelf: Optional[str] = None
    storage_row: Optional[str] = None
    image_url: Optional[str] = None
    requires_prescription: Optional[bool] = None
    is_active: Optional[bool] = None


class MedicineResponse(MedicineBase):
    id: str
    stock_quantity: float
    is_active: bool
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class InventoryLogResponse(BaseModel):
    id: str
    medicine_id: str
    user_id: str
    change_type: str
    quantity: float
    previous_stock: float
    new_stock: float
    reason: Optional[str] = None
    created_at: datetime
    model_config = {"from_attributes": True}


class StockAdjustRequest(BaseModel):
    medicine_id: str
    quantity: float
    change_type: str = "adjust"  # in | out | adjust
    reason: Optional[str] = None
