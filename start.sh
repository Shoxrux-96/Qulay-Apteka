#!/bin/bash
echo "=== Apteka tizimini ishga tushirish ==="

# PostgreSQL ni ishga tushirish
echo "PostgreSQL ishga tushirilmoqda..."
sudo systemctl start postgresql
sleep 2

if pg_lsclusters | grep -q "online"; then
    echo "✓ PostgreSQL ishga tushdi"
else
    echo "✗ PostgreSQL ishga tushmadi!"
    exit 1
fi

# Backend ni orqa fonda ishga tushirish
echo "Backend ishga tushirilmoqda..."
cd /home/shoxrux/Desktop/apteka/backend
source venv/bin/activate
python run.py &
BACKEND_PID=$!
echo "✓ Backend PID: $BACKEND_PID (port 8010)"

sleep 2

# Frontend ni ishga tushirish
echo "Frontend ishga tushirilmoqda..."
cd /home/shoxrux/Desktop/apteka/frontend
npm run dev &
FRONTEND_PID=$!
echo "✓ Frontend PID: $FRONTEND_PID (port 5173)"

echo ""
echo "=== Tizim ishga tushdi ==="
echo "Frontend: http://localhost:5173"
echo "Backend:  http://localhost:8010"
echo ""
echo "To'xtatish uchun: Ctrl+C"

wait
