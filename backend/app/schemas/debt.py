from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date


class DebtBase(BaseModel):
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    customer_name: str
    customer_phone: Optional[str] = None
    amount: float = 0
    description: Optional[str] = None
    due_date: Optional[date] = None


class DebtCreate(DebtBase):
    pass


class DebtUpdate(BaseModel):
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    amount: Optional[float] = None
    paid_amount: Optional[float] = None
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: Optional[str] = None


class DebtPayment(BaseModel):
    paid_amount: float
    notes: Optional[str] = None


class DebtResponse(DebtBase):
    id: str
    paid_amount: float
    status: str
    created_at: datetime
    updated_at: datetime
    branch_id: Optional[str] = None
    model_config = {"from_attributes": True}
