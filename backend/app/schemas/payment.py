from pydantic import BaseModel, model_validator
from typing import Optional
from datetime import datetime


class PaymentCreate(BaseModel):
    pharmacy_id: Optional[str] = None
    factory_id: Optional[str] = None
    amount: float = 0
    payment_method: str = "cash"
    payment_provider: Optional[str] = None
    transaction_id: Optional[str] = None
    period_start: Optional[datetime] = None
    period_end: Optional[datetime] = None
    notes: Optional[str] = None

    @model_validator(mode="after")
    def check_entity(self):
        if not self.pharmacy_id and not self.factory_id:
            raise ValueError("pharmacy_id yoki factory_id talab qilinadi")
        return self


class PaymentUpdate(BaseModel):
    status: Optional[str] = None
    transaction_id: Optional[str] = None
    notes: Optional[str] = None


class PaymentResponse(BaseModel):
    id: str
    pharmacy_id: Optional[str] = None
    factory_id: Optional[str] = None
    amount: float
    payment_method: str
    payment_provider: Optional[str] = None
    transaction_id: Optional[str] = None
    status: str
    period_start: Optional[datetime] = None
    period_end: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime
    model_config = {"from_attributes": True}
