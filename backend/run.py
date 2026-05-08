"""
Backend serverni to'g'ri portda ishga tushirish uchun skript.
Ishlatish: python run.py

Nginx bilan ishlanganda HOST=127.0.0.1 (faqat localhost).
To'g'ridan-to'g'ri kirish kerak bo'lganda HOST=0.0.0.0.
"""
import os
import uvicorn

if __name__ == "__main__":
    from app.config import settings
    # Nginx orqali ishlanganda faqat localhost eshitadi.
    # .env faylida BIND_HOST=0.0.0.0 qo'yilsa tashqaridan ham kirish mumkin.
    host = os.getenv("BIND_HOST", "127.0.0.1")
    print(f"Backend http://{host}:{settings.PORT} portida ishga tushmoqda...")
    uvicorn.run(
        "app.main:app",
        host=host,
        port=settings.PORT,
        reload=True,
    )
