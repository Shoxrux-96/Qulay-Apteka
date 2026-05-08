import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.fiscal_receipt import FiscalReceipt

router = APIRouter(prefix="/receipts", tags=["Receipts"])


@router.get("/{receipt_id}")
async def get_receipt(receipt_id: str, db: AsyncSession = Depends(get_db)):
    """QR-kod skanerlanganda ochiq ko'rinadigan chek (autentifikatsiya talab qilinmaydi)."""
    result = await db.execute(select(FiscalReceipt).where(FiscalReceipt.id == receipt_id))
    receipt = result.scalar_one_or_none()
    if not receipt:
        raise HTTPException(status_code=404, detail="Chek topilmadi")
    items = []
    if receipt.items_json:
        try:
            items = json.loads(receipt.items_json)
        except Exception:
            items = []
    return {
        "id": receipt.id,
        "receipt_number": receipt.receipt_number,
        "sale_id": receipt.sale_id,
        "pharmacy_name": receipt.pharmacy_name,
        "pharmacy_inn": receipt.pharmacy_inn,
        "pharmacy_address": receipt.pharmacy_address,
        "cashier_name": receipt.cashier_name,
        "customer_name": receipt.customer_name,
        "payment_method": receipt.payment_method,
        "total_amount": float(receipt.total_amount),
        "items": items,
        "created_at": receipt.created_at.isoformat() if receipt.created_at else None,
    }
