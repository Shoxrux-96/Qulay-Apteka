from pathlib import Path
from fastapi import FastAPI, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from sqlalchemy.ext.asyncio import AsyncSession
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from app.middleware.security import SecurityHeadersMiddleware, RequestSizeLimitMiddleware
from app.core.rate_key import get_rate_limit_key

# Support both package-style import and local module import depending on how
# uvicorn is invoked. Some environments run this module as a top-level script
# (no parent package), which breaks absolute imports like `from app.config ...`.
try:
    from app.config import settings
except ModuleNotFoundError:
    # Fallback to local module if running from the package root (backend/app)
    from config import settings
from app.database import engine, Base, AsyncSessionLocal, get_db

# Import all models to register them with SQLAlchemy
from app.models import (
    user,
    region,
    tariff,
    pharmacy,
    branch,
    factory,
    medicine,
    sale,
    order,
    marketplace,
    payment,
    debt,
    campaign,
    notification,
    commission,
)  # noqa: F401
from app.models import fiscal_receipt  # noqa: F401

import uuid
from sqlalchemy import select, func
from app.models.user import User, UserRole
from app.models.factory import Factory
from app.models.medicine import Medicine
from app.models.pharmacy import Pharmacy
from app.core.security import get_password_hash

from app.routers import (
    auth,
    users,
    regions,
    pharmacies,
    branches,
    factories,
    tariffs,
    medicines,
    sales,
    orders,
    marketplace,
    payments,
    debts,
    reports,
    campaigns,
    upload,
    notifications,
    public,
    commission,
    seo,
    receipts,
)


async def seed_default_users():
    """Faqat admin va owner super-foydalanuvchilarini yaratadi.

    Mavjud foydalanuvchilar parolini HECH QACHON o'zgartirmaydi —
    faqat yo'q bo'lsa yaratadi va is_active=True ni kafolatlaydi.
    """
    # Faqat tizim super-foydalanuvchilari — haqiqiy foydalanuvchilar bu yerda bo'lmasin
    SEED_USERS = [
        {"email": "admin@pharmahub.uz",         "full_name": "Super Admin",    "password": "Admin@12345", "role": "admin"},
        {"email": "xudoynazarov9695@gmail.com", "full_name": "Shoxrux Admin",  "password": "Admin@12345", "role": "admin"},
        {"email": "owner@pharmahub.uz",         "full_name": "Pharmacy Owner", "password": "Owner@12345", "role": "owner"},
    ]

    async with AsyncSessionLocal() as db:
        for d in SEED_USERS:
            user = (await db.execute(
                select(User).where(User.email == d["email"])
            )).scalar_one_or_none()

            if not user:
                # Faqat yangi bo'lsa yaratamiz
                user = User(
                    id=str(uuid.uuid4()),
                    email=d["email"],
                    full_name=d["full_name"],
                    hashed_password=get_password_hash(d["password"]),
                    is_active=True,
                )
                db.add(user)
                await db.flush()
                db.add(UserRole(id=str(uuid.uuid4()), user_id=user.id, role=d["role"]))
            else:
                # Mavjud user — parolni HECH QACHON o'zgartirmaymiz
                # Faqat is_active ni kafolatlash
                if not user.is_active:
                    user.is_active = True
                    db.add(user)

                # Rolni tekshir va yo'q bo'lsa qo'shish
                role_row = (await db.execute(
                    select(UserRole).where(UserRole.user_id == user.id)
                )).scalar_one_or_none()
                if not role_row:
                    db.add(UserRole(id=str(uuid.uuid4()), user_id=user.id, role=d["role"]))

        await db.commit()


async def run_migrations():
    """Mavjud jadvallarni yangi ustunlar bilan yangilash."""
    from sqlalchemy import text
    async with engine.begin() as conn:
        # marketplace_products jadvaliga is_published ustunini qo'shish
        await conn.execute(text(
            "ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE"
        ))
        # branch-aware ishlash uchun yangi ustunlar
        await conn.execute(text(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id VARCHAR"
        ))
        await conn.execute(text(
            "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS branch_id VARCHAR"
        ))
        await conn.execute(text(
            "ALTER TABLE sales ADD COLUMN IF NOT EXISTS branch_id VARCHAR"
        ))
        await conn.execute(text(
            "ALTER TABLE inventory_logs ADD COLUMN IF NOT EXISTS branch_id VARCHAR"
        ))
        # tenant DB URL for factories and pharmacies (optional)
        await conn.execute(text(
            "ALTER TABLE factories ADD COLUMN IF NOT EXISTS tenant_db_url VARCHAR"
        ))
        await conn.execute(text(
            "ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS tenant_db_url VARCHAR"
        ))
        # Subscription blocking columns
        await conn.execute(text(
            "ALTER TABLE pharmacies ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT FALSE"
        ))
        await conn.execute(text(
            "ALTER TABLE factories ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT FALSE"
        ))
        await conn.execute(text(
            "ALTER TABLE factories ADD COLUMN IF NOT EXISTS subscription_end TIMESTAMPTZ"
        ))
        # Storage location columns
        await conn.execute(text(
            "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS storage_room VARCHAR(100)"
        ))
        await conn.execute(text(
            "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS storage_shelf VARCHAR(50)"
        ))
        await conn.execute(text(
            "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS storage_row VARCHAR(50)"
        ))
        # Profit tracking: save cost_price at sale time
        await conn.execute(text(
            "ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2) DEFAULT 0"
        ))
        # Fiscal receipts table (created by create_all, just ensure it exists)
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS fiscal_receipts (
                id VARCHAR PRIMARY KEY,
                receipt_number VARCHAR(60) UNIQUE NOT NULL,
                sale_id VARCHAR NOT NULL,
                pharmacy_id VARCHAR,
                branch_id VARCHAR,
                pharmacy_name VARCHAR(255),
                pharmacy_inn VARCHAR(50),
                pharmacy_address VARCHAR(500),
                cashier_name VARCHAR(255),
                customer_name VARCHAR(255),
                payment_method VARCHAR(20),
                total_amount NUMERIC(14,2) NOT NULL,
                items_json TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
        """))
        # Marketplace commission tables are created automatically by create_all
        # Ensure default settings row exists (handled by router on first request)


@asynccontextmanager
async def lifespan(app: FastAPI):
    import asyncio
    from app.services.subscription_scheduler import run_scheduler

    # Startup: create tables if not exists (dev only — use alembic in prod)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await run_migrations()
    await seed_default_users()

    # Start subscription scheduler as background task
    scheduler_task = asyncio.create_task(run_scheduler())

    yield

    # Shutdown
    scheduler_task.cancel()
    try:
        await scheduler_task
    except asyncio.CancelledError:
        pass
    await engine.dispose()


# Rate limiter:
#   authenticated requests  → user ID-based  (har bir foydalanuvchi alohida kvota)
#   unauthenticated (login) → IP-based       (auth.py da alohida @limiter.limit)
# Global default yo'q — faqat auth routerda explicit limitlar qo'llanadi
limiter = Limiter(key_func=get_rate_limit_key)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="PharmaHub — Aptekalar uchun CRM va Marketplace platformasi",
    lifespan=lifespan,
    # Disable /docs and /redoc in production to reduce attack surface
    # docs_url=None, redoc_url=None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Middleware — order matters: outermost runs first on request, last on response
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestSizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

# Routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(regions.router, prefix="/api/v1")
app.include_router(pharmacies.router, prefix="/api/v1")
app.include_router(branches.router, prefix="/api/v1")
app.include_router(factories.router, prefix="/api/v1")
app.include_router(tariffs.router, prefix="/api/v1")
app.include_router(medicines.router, prefix="/api/v1")
app.include_router(sales.router, prefix="/api/v1")
app.include_router(orders.router, prefix="/api/v1")
app.include_router(marketplace.router, prefix="/api/v1")
app.include_router(payments.router, prefix="/api/v1")
app.include_router(debts.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(campaigns.router, prefix="/api/v1")
app.include_router(upload.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(public.router, prefix="/api/v1")
app.include_router(commission.router, prefix="/api/v1")
app.include_router(receipts.router, prefix="/api/v1")
app.include_router(seo.router)

# Static file serving for uploaded images
_uploads_dir = Path(__file__).resolve().parent.parent / "uploads"
_uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_uploads_dir)), name="uploads")


@app.get("/api/v1/public/stats")
async def public_stats(db: AsyncSession = Depends(get_db)):
    """Login talab qilmaydigan ochiq statistika — LandingPage uchun."""
    from app.database import AsyncSessionLocal as _ses
    med_count = (await db.execute(
        select(func.count()).select_from(Medicine).where(Medicine.is_active == True)
    )).scalar_one()
    ph_count = (await db.execute(
        select(func.count()).select_from(Pharmacy).where(Pharmacy.is_active == True)
    )).scalar_one()
    return {"medicine_count": med_count, "pharmacy_count": ph_count}


@app.get("/")
async def root():
    return {
        "message": "PharmaHub API",
        "version": settings.APP_VERSION,
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}


# trigger reload

