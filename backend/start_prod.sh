#!/bin/bash
# ============================================================
# Production rejimda FastAPI ishga tushirish
# 4 ta parallel worker → ~4x ko'proq so'rov qabul qiladi
#
# Ishlatish: bash start_prod.sh
# ============================================================
cd "$(dirname "$0")"
source venv/bin/activate

CPU_CORES=$(nproc)
WORKERS=$((CPU_CORES * 2 + 1))
# 1000+ foydalanuvchi uchun min 4, max 8 worker
WORKERS=$(( WORKERS < 4 ? 4 : (WORKERS > 8 ? 8 : WORKERS) ))

echo "CPU yadrolari: $CPU_CORES → $WORKERS worker ishga tushirilmoqda..."

# gunicorn + uvicorn workers = eng samarali kombinatsiya
# --reload OLIB TASHLANGAN (production da kerak emas)
exec gunicorn app.main:app \
    --workers $WORKERS \
    --worker-class uvicorn.workers.UvicornWorker \
    --bind 127.0.0.1:8010 \
    --worker-connections 1000 \
    --timeout 60 \
    --keepalive 5 \
    --access-logfile /var/log/apteka-access.log \
    --error-logfile /var/log/apteka-error.log \
    --log-level warning
