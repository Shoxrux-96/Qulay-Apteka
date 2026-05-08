#!/bin/bash
# ============================================================
# Apteka loyihasi uchun bepul xavfsizlik va performance sozlamasi
# Ishga tushirish: sudo bash setup-security.sh
# ============================================================
set -e

echo "══════════════════════════════════════════════"
echo "  Apteka xavfsizlik + performance sozlamalari"
echo "══════════════════════════════════════════════"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ── 1. Kerakli paketlarni o'rnatish ──────────────────────
echo ""
echo "▶ 1/6  Fail2ban va UFW o'rnatilmoqda..."
apt-get update -qq
apt-get install -y fail2ban ufw

# ── 2. PostgreSQL max_connections ─────────────────────────
echo ""
echo "▶ 2/6  PostgreSQL sozlanmoqda (1000+ foydalanuvchi uchun)..."

PG_CONF=$(find /etc/postgresql -name "postgresql.conf" 2>/dev/null | head -1)
if [ -n "$PG_CONF" ]; then
    # max_connections = 300 (har bir worker 60 ulanish → 4 worker = 240 + zaxira)
    sed -i "s/^#*max_connections\s*=.*/max_connections = 300/" "$PG_CONF"
    # shared_buffers — RAMning 25%
    TOTAL_RAM_MB=$(free -m | awk '/^Mem:/{print $2}')
    SHARED_BUFFERS=$((TOTAL_RAM_MB / 4))
    sed -i "s/^#*shared_buffers\s*=.*/shared_buffers = ${SHARED_BUFFERS}MB/" "$PG_CONF"
    systemctl restart postgresql
    echo "  ✓ PostgreSQL max_connections=300 ga sozlandi"
else
    echo "  ⚠  postgresql.conf topilmadi — qo'lda sozlash kerak"
fi

# ── 3. Nginx konfiguratsiyasi ─────────────────────────────
echo ""
echo "▶ 3/6  Nginx konfiguratsiya qilinmoqda..."

# worker_connections oshirish (1000+ foydalanuvchi uchun)
sed -i "s/worker_connections\s*[0-9]*/worker_connections 2048/" /etc/nginx/nginx.conf

# gzip yoqish (trafik kamaytirish)
if ! grep -q "gzip on" /etc/nginx/nginx.conf; then
    sed -i '/gzip_disable/a\\tgzip on;\n\tgzip_types text/plain application/json application/javascript text/css;\n\tgzip_min_length 256;' /etc/nginx/nginx.conf
fi

# Rate limit zonalari
if ! grep -q "limit_req_zone" /etc/nginx/nginx.conf; then
    sed -i '/http {/a\\t# Rate limit zonalari\n\tlimit_req_zone $binary_remote_addr zone=api_general:10m rate=30r\/s;\n\tlimit_req_zone $binary_remote_addr zone=api_auth:10m    rate=5r\/m;\n\tlimit_req_zone $binary_remote_addr zone=api_login:10m   rate=10r\/m;\n\tlimit_conn_zone $binary_remote_addr zone=conn_limit:10m;' /etc/nginx/nginx.conf
fi

rm -f /etc/nginx/sites-enabled/default
cp "$SCRIPT_DIR/nginx-apteka.conf" /etc/nginx/sites-available/apteka
ln -sf /etc/nginx/sites-available/apteka /etc/nginx/sites-enabled/apteka

nginx -t
systemctl enable nginx
systemctl restart nginx
echo "  ✓ Nginx ishga tushdi"

# ── 4. Fail2ban konfiguratsiyasi ──────────────────────────
echo ""
echo "▶ 4/6  Fail2ban konfiguratsiya qilinmoqda..."

cp "$SCRIPT_DIR/fail2ban-apteka.conf"           /etc/fail2ban/jail.d/apteka.conf
cp "$SCRIPT_DIR/fail2ban-nginx-rate-limit.conf" /etc/fail2ban/filter.d/nginx-rate-limit.conf

systemctl enable fail2ban
systemctl restart fail2ban
echo "  ✓ Fail2ban ishga tushdi"

# ── 5. UFW Firewall ───────────────────────────────────────
echo ""
echo "▶ 5/6  Firewall (UFW) sozlanmoqda..."

ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw deny 8010/tcp
ufw deny 8080/tcp
ufw --force enable
echo "  ✓ Firewall yoqildi"

# ── 6. Log fayllari ───────────────────────────────────────
echo ""
echo "▶ 6/6  Log fayllari yaratilmoqda..."

touch /var/log/apteka-access.log /var/log/apteka-error.log
chown shoxrux:shoxrux /var/log/apteka-access.log /var/log/apteka-error.log 2>/dev/null || true
echo "  ✓ Loglar: /var/log/apteka-*.log"

# ── Natija ────────────────────────────────────────────────
echo ""
echo "══════════════════════════════════════════════"
echo "  ✅  Sozlama tugadi!"
echo "══════════════════════════════════════════════"
echo ""
echo "  Nginx:      $(systemctl is-active nginx)"
echo "  Fail2ban:   $(systemctl is-active fail2ban)"
echo "  Firewall:   $(ufw status | head -1)"
echo "  PostgreSQL: $(systemctl is-active postgresql 2>/dev/null || echo 'standalone')"
echo ""
echo "  Production rejimda ishga tushirish:"
echo "    cd /home/shoxrux/Desktop/apteka/backend"
echo "    bash start_prod.sh"
echo ""
echo "  Monitoring:"
echo "    fail2ban-client status nginx-rate-limit"
echo "    tail -f /var/log/nginx/access.log"
echo "    tail -f /var/log/apteka-error.log"
echo ""
