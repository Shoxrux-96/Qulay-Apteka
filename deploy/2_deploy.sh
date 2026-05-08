#!/bin/bash
# ============================================================
# QulayApteka — Deploy skripti (birinchi marta)
# Ubuntu 22.04 VPS
# Ishlatish: sudo bash 2_deploy.sh
# ============================================================
set -e

APP_DIR="/var/www/pharmahub"
REPO="https://github.com/Shoxrux-96/QulayAPteka---aslida-oddiy-CRM-emas-balki-dorixonalar-uchun-maxsus-moslashtirilgan-boshqaruv-tizimi..git"

# ── Log papkasini yaratish ────────────────────────────────
mkdir -p /var/log/pharmahub
chown www-data:www-data /var/log/pharmahub

# ── 1. Kodni olish ────────────────────────────────────────
echo ">>> [1/6] Kodni yuklab olish..."
if [ -d "$APP_DIR/.git" ]; then
    cd $APP_DIR && git pull origin main
else
    git clone $REPO $APP_DIR
fi

# ── 2. Backend sozlash ────────────────────────────────────
echo ">>> [2/6] Backend sozlash..."
cd $APP_DIR/backend

python3.11 -m venv venv
source venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt -q

# .env tekshirish
if [ ! -f ".env" ]; then
    echo ""
    echo "❌ backend/.env fayli topilmadi!"
    echo "   Quyidagi buyruq bilan yarating:"
    echo ""
    echo "   nano $APP_DIR/backend/.env"
    echo ""
    echo "   Kerakli qiymatlar:"
    echo "   DATABASE_URL=postgresql+asyncpg://pharmahub:PAROL@localhost:5432/pharmahub"
    echo "   SECRET_KEY=\$(openssl rand -hex 32)"
    echo "   DEBUG=False"
    echo "   ALLOWED_ORIGINS=[\"https://qulay-apteka.uz\",\"https://www.qulay-apteka.uz\"]"
    exit 1
fi

# Production sozlamalar tekshiruvi
if grep -q "DEBUG=True" .env; then
    echo "❌ backend/.env da DEBUG=True bor — production da False bo'lishi kerak!"
    exit 1
fi
if grep -q "your-super-secret-key" .env; then
    echo "❌ SECRET_KEY o'zgartirilmagan! openssl rand -hex 32 bilan yangi kalit yarating."
    exit 1
fi
if grep -q "password" .env && grep -q "localhost" .env && ! grep -q "pharmahub" .env; then
    echo "❌ DATABASE_URL hali standart holda — production parolni kiriting!"
    exit 1
fi

echo "  ✓ backend/.env to'g'ri"

# ── 3. Frontend build ─────────────────────────────────────
echo ">>> [3/6] Frontend build qilish..."
cd $APP_DIR/frontend

# frontend .env
if [ ! -f ".env" ]; then
    echo "VITE_API_BASE_URL=/api/v1" > .env
fi

npm install --silent
npm run build

echo "  ✓ Frontend build tayyor"

# ── 4. Nginx uchun fayllar ────────────────────────────────
echo ">>> [4/6] Frontend fayllarini nginx uchun joylashtirish..."
rm -rf /var/www/pharmahub-frontend
cp -r $APP_DIR/frontend/dist /var/www/pharmahub-frontend
chown -R www-data:www-data /var/www/pharmahub-frontend

# ── 5. Nginx konfiguratsiya ────────────────────────────────
echo ">>> [5/6] Nginx konfiguratsiya..."

# rate_limit zonalari nginx.conf ga
if ! grep -q "limit_req_zone" /etc/nginx/nginx.conf; then
    sed -i '/http {/a\\tlimit_req_zone  $binary_remote_addr zone=api_general:10m  rate=30r\/s;\n\tlimit_req_zone  $binary_remote_addr zone=api_login:10m    rate=10r\/m;\n\tlimit_req_zone  $binary_remote_addr zone=api_register:10m rate=5r\/m;\n\tlimit_conn_zone $binary_remote_addr zone=conn_limit:10m;' /etc/nginx/nginx.conf
fi

cp $APP_DIR/deploy/nginx.conf /etc/nginx/sites-available/pharmahub
ln -sf /etc/nginx/sites-available/pharmahub /etc/nginx/sites-enabled/pharmahub
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# ── 6. Systemd service ────────────────────────────────────
echo ">>> [6/6] Backend service o'rnatish..."
cp $APP_DIR/deploy/pharmahub-backend.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable pharmahub-backend
systemctl restart pharmahub-backend
sleep 3

# Status tekshirish
if systemctl is-active --quiet pharmahub-backend; then
    echo "  ✓ Backend ishga tushdi"
else
    echo "  ❌ Backend ishga tushmadi. Logni ko'ring:"
    echo "     journalctl -u pharmahub-backend -n 30 --no-pager"
    exit 1
fi

# ── Natija ────────────────────────────────────────────────
echo ""
echo "════════════════════════════════════════════"
echo "  ✅  Deploy muvaffaqiyatli tugadi!"
echo "════════════════════════════════════════════"
echo ""
echo "  Sayt:    http://\$(curl -s ifconfig.me) (hozircha HTTP)"
echo "  Loglar:  journalctl -u pharmahub-backend -f"
echo "  Nginx:   tail -f /var/log/nginx/pharmahub_error.log"
echo ""
echo "  Keyingi qadam — SSL sertifikat:"
echo "    sudo bash $APP_DIR/deploy/4_ssl.sh qulay-apteka.uz"
echo ""
