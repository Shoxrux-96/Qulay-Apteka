from pydantic_settings import BaseSettings
from pydantic import field_validator
from typing import List
import os


class Settings(BaseSettings):
    # App
    APP_NAME: str = "PharmaHub API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    # Server
    PORT: int = 8010

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:password@localhost:5432/pharmahub"

    # JWT
    SECRET_KEY: str = "your-super-secret-key-change-in-production-min-32-chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "https://qulay-apteka.uz",
        "https://www.qulay-apteka.uz",
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "http://localhost:8081",
        "http://127.0.0.1:8080",
        "http://127.0.0.1:8081",
    ]

    @field_validator("DEBUG", mode="before")
    @classmethod
    def parse_debug(cls, value):
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"release", "production", "prod", "false", "0", "no", "off"}:
                return False
            if normalized in {"debug", "development", "dev", "true", "1", "yes", "on"}:
                return True
        return value

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()

# Ishlab chiqarish muhitida xavfli standart qiymatlarni tekshirish
_DEFAULT_SECRET = "your-super-secret-key-change-in-production-min-32-chars"
if not settings.DEBUG and settings.SECRET_KEY == _DEFAULT_SECRET:
    raise RuntimeError(
        "XAVF: SECRET_KEY o'zgartirilmagan! "
        ".env faylida SECRET_KEY=<kamida 32 ta belgidan iborat tasodifiy kalit> qo'ying."
    )
