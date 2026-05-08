#!/bin/bash
# ============================================================
# QulayApteka — Yangilanish skripti (keyingi deploylar)
# Ishlatish: sudo bash 3_update.sh
# ============================================================
set -e

APP_DIR="/var/www/pharmahub"

echo ">>> [1/4] Yangi kodni olish..."
cd $APP_DIR

# Joriy o'zgarishlarni saqlash
git stash 2>/dev/null || true
git pull origin main

echo ">>> [2/4] Backend yangilash..."
cd $APP_DIR/backend
source venv/bin/activate
pip install -r requirements.txt -q

# Agar yangi migration bo'lsa (run_migrations avtomatik bajariladi startup da)
echo "  → Service qayta ishga tushirilmoqda (graceful reload)..."
systemctl reload pharmahub-backend 2>/dev/null || systemctl restart pharmahub-backend
sleep 3

if systemctl is-active --quiet pharmahub-backend; then
    echo "  ✓ Backend ishlayapti"
else
    echo "  ❌ Backend crash bo'ldi! Avvalgi versiyaga qaytish..."
    git stash pop 2>/dev/null || true
    systemctl restart pharmahub-backend
    echo "  Logni ko'ring: journalctl -u pharmahub-backend -n 50 --no-pager"
    exit 1
fi

echo ">>> [3/4] Frontend yangilash..."
cd $APP_DIR/frontend
npm install --silent
npm run build

rm -rf /var/www/pharmahub-frontend
cp -r dist /var/www/pharmahub-frontend
chown -R www-data:www-data /var/www/pharmahub-frontend

echo ">>> [4/4] Nginx reload..."
nginx -t && systemctl reload nginx

echo ""
echo "✅ Yangilanish tugadi! ($(date '+%Y-%m-%d %H:%M'))"
echo "Loglar: journalctl -u pharmahub-backend -f"
