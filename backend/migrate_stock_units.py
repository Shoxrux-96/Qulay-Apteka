# -*- coding: utf-8 -*-
"""
Migration: stock_quantity ni NUMERIC ga o'tkazish, sell_unit va image_url qo'shish.
Ishga tushirish: python migrate_stock_units.py
"""
import asyncio
import asyncpg
import os
import sys
from dotenv import load_dotenv

# Windows terminal encoding fix
if sys.platform == "win32":
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost/pharmahub")
if DATABASE_URL.startswith("postgresql+asyncpg://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://")


async def run_step(conn, sql: str, label: str):
    try:
        await conn.execute(sql)
        print(f"[OK] {label}")
    except Exception as e:
        msg = str(e)
        if "already exists" in msg or "does not exist" in msg.lower():
            print(f"[SKIP] {label} (already done or not needed)")
        else:
            raise


async def migrate():
    conn = await asyncpg.connect(DATABASE_URL)
    try:
        print("Migration starting...")

        await run_step(conn, """
            ALTER TABLE medicines
                ALTER COLUMN stock_quantity TYPE NUMERIC(15,4) USING stock_quantity::NUMERIC,
                ALTER COLUMN min_stock_level TYPE NUMERIC(15,4) USING min_stock_level::NUMERIC
        """, "medicines.stock_quantity, min_stock_level -> NUMERIC(15,4)")

        await run_step(conn, """
            ALTER TABLE inventory_logs
                ALTER COLUMN quantity TYPE NUMERIC(15,4) USING quantity::NUMERIC,
                ALTER COLUMN previous_stock TYPE NUMERIC(15,4) USING previous_stock::NUMERIC,
                ALTER COLUMN new_stock TYPE NUMERIC(15,4) USING new_stock::NUMERIC
        """, "inventory_logs columns -> NUMERIC(15,4)")

        await run_step(conn, """
            ALTER TABLE sale_items
                ADD COLUMN IF NOT EXISTS sell_unit VARCHAR(50),
                ADD COLUMN IF NOT EXISTS unit_quantity INTEGER
        """, "sale_items.sell_unit, unit_quantity columns added")

        await run_step(conn, """
            ALTER TABLE medicines
                ADD COLUMN IF NOT EXISTS image_url VARCHAR(500)
        """, "medicines.image_url column added")

        print("\nMigration completed successfully!")

    except Exception as e:
        print(f"\nError: {e}")
        raise
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(migrate())
