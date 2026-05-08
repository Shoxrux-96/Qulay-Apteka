from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date


class MarketplaceProductBase(BaseModel):
    name: str
    generic_name: Optional[str] = None
    inn: Optional[str] = None
    category: Optional[str] = None
    manufacturer: Optional[str] = None
    manufacturer_country: Optional[str] = None
    description: Optional[str] = None
    unit: str = "dona"
    price: float = 0
    min_order_quantity: int = 1
    stock_available: int = 0
    batch_number: Optional[str] = None
    expire_date: Optional[date] = None
    storage_temperature: Optional[str] = None
    image_url: Optional[str] = None
    factory_id: Optional[str] = None


class MarketplaceProductCreate(MarketplaceProductBase):
    pass


class MarketplaceProductUpdate(BaseModel):
    name: Optional[str] = None
    generic_name: Optional[str] = None
    inn: Optional[str] = None
    category: Optional[str] = None
    manufacturer: Optional[str] = None
    manufacturer_country: Optional[str] = None
    description: Optional[str] = None
    unit: Optional[str] = None
    price: Optional[float] = None
    min_order_quantity: Optional[int] = None
    stock_available: Optional[int] = None
    batch_number: Optional[str] = None
    expire_date: Optional[date] = None
    storage_temperature: Optional[str] = None
    image_url: Optional[str] = None
    is_active: Optional[bool] = None
    is_published: Optional[bool] = None


class MarketplaceProductResponse(MarketplaceProductBase):
    id: str
    is_active: bool
    is_published: bool = False
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class FactoryInventoryLogResponse(BaseModel):
    id: str
    factory_id: str
    product_id: str
    user_id: str
    change_type: str
    quantity: int
    previous_stock: int
    new_stock: int
    reason: Optional[str] = None
    created_at: datetime
    model_config = {"from_attributes": True}


class FactoryStockAdjustRequest(BaseModel):
    product_id: str
    quantity: int
    change_type: str = "adjust"
    reason: Optional[str] = None
