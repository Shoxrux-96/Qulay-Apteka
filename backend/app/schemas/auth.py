from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
import re

# Characters that are dangerous in SQL/script contexts
_DANGEROUS = re.compile(r"[;'\"\-\-\\/<>]")


def _safe_str(v: str, field: str = "field", max_len: int = 255) -> str:
    if len(v) > max_len:
        raise ValueError(f"{field} is too long (max {max_len} characters)")
    if _DANGEROUS.search(v):
        raise ValueError(f"{field} contains invalid characters")
    return v.strip()


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str
    phone: Optional[str] = None
    role: str = "pharmacist"
    pharmacy_id: Optional[str] = None
    branch_id: Optional[str] = None
    factory_id: Optional[str] = None

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if len(v) > 128:
            raise ValueError("Password too long")
        return v

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        return _safe_str(v, "full_name", max_len=100)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        # Allow only digits, +, -, spaces, parentheses
        if not re.match(r"^[\d\+\-\s\(\)]{7,20}$", v):
            raise ValueError("Invalid phone number format")
        return v

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        allowed = {"admin", "owner", "pharmacist", "factory_owner", "cashier"}
        if v not in allowed:
            raise ValueError(f"Invalid role. Allowed: {allowed}")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) > 128:
            raise ValueError("Password too long")
        return v


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    full_name: str
    role: Optional[str] = None
    branch_id: Optional[str] = None


class RefreshRequest(BaseModel):
    refresh_token: str


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if len(v) > 128:
            raise ValueError("Password too long")
        return v
