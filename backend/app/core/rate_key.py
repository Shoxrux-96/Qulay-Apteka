"""
Rate limiting uchun kalit funksiya.

Autentifikatsiyalangan so'rovlar  → JWT user ID asosida limit
                                    (bir IP'dagi 50 kassir mustaqil kvota oladi)
Autentifikatsiyalanmagan so'rovlar → IP asosida limit
                                    (login/register spam himoyasi)
"""
from fastapi import Request
from slowapi.util import get_remote_address


def get_rate_limit_key(request: Request) -> str:
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth.split(" ", 1)[1]
        try:
            from app.core.security import decode_token
            payload = decode_token(token)
            if payload and payload.get("sub"):
                # Har bir foydalanuvchi o'z kvotasini oladi
                return f"user:{payload['sub']}"
        except Exception:
            pass
    # Token yo'q yoki yaroqsiz → IP bo'yicha
    return get_remote_address(request)
