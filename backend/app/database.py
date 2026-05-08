from typing import Dict, Optional

from sqlalchemy.ext.asyncio import (
    create_async_engine,
    AsyncSession,
    async_sessionmaker,
    AsyncEngine,
)
from sqlalchemy.orm import DeclarativeBase
from app.config import settings


# Async engine — bir process uchun optimal sozlamalar.
# Async I/O tufayli 1000 ta parallel request oz sonli ulanish bilan
# navbat bo'lib ishlaydi (pool_timeout davomida kutadi, xato bermaydi).
#
# pool_size=20      — doim ochiq ulanishlar soni
# max_overflow=40   — yuklama ko'tarilganda qo'shimcha ulanishlar
# pool_timeout=30   — bo'sh ulanish kutish vaqti (soniya)
# pool_recycle=1800 — ulanishni 30 daqiqada yangilash (stale connection)
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=40,
    pool_timeout=30,
    pool_recycle=1800,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


# cache tenant engines per URL to avoid recreating engines repeatedly
_tenant_engines: Dict[str, AsyncEngine] = {}


def _get_or_create_tenant_engine(db_url: str) -> AsyncEngine:
    engine = _tenant_engines.get(db_url)
    if engine is None:
        engine = create_async_engine(
            db_url,
            echo=settings.DEBUG,
            pool_pre_ping=True,
            pool_size=10,
            max_overflow=20,
            pool_timeout=30,
            pool_recycle=1800,
        )
        _tenant_engines[db_url] = engine
    return engine


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def get_tenant_db(tenant_db_url: Optional[str] = None):
    """
    Yield an AsyncSession bound to the tenant DB if `tenant_db_url` is provided,
    otherwise yield the central app DB session.
    """
    if not tenant_db_url:
        # fallback to central DB
        async with AsyncSessionLocal() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise
            finally:
                await session.close()

    else:
        engine = _get_or_create_tenant_engine(tenant_db_url)
        SessionLocal = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
        async with SessionLocal() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise
            finally:
                await session.close()
