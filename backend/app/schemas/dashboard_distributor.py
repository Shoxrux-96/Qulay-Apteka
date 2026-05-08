from pydantic import BaseModel
from typing import Optional


class DistributorDashboard(BaseModel):
    total_debts: float
    unpaid_debts: int
    total_medicines: int
    low_stock_medicines: int
    upcoming_due_debts: int
