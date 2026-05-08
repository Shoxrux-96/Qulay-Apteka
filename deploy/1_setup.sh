#!/bin/bash
# ============================================================
# QulayApteka — VPS birinchi marta sozlash skripti
# Ubuntu 22.04 uchun
# Ishlatish: sudo bash 1_setup.sh
# ============================================================
set -e

echo ">>> Tizimni yangilash..."
apt update && apt upgrade -y

echo ">>> Kerakli paketlarni o'rnatish..."
apt install -y python3.11 python3.11-venv python3-pip \
    nginx postgresql postgresql-contrib \
    git curl ufw certbot python3-certbot-nginx

echo ">>> Node.js 20 o'rnatish..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

echo ">>> PostgreSQL sozlash..."
systemctl start postgresql
systemctl enable postgresql

# Foydalanuvchi va DB yaratish
sudo -u postgres psql <<EOF
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'pharmahub') THEN
    CREATE USER pharmahub WITH PASSWORD 'StrongPassword123!';
  END IF;
END
\$\$;
SELECT 'CREATE DATABASE pharmahub OWNER pharmahub'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'pharmahub')\gexec
GRANT ALL PRIVILEGES ON DATABASE pharmahub TO pharmahub;
EOF

echo ">>> Firewall sozlash..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo ">>> /var/www/pharmahub papkasini yaratish..."
mkdir -p /var/www/pharmahub

echo ""
echo "✅ Setup tugadi!"
echo "Keyingi qadam: bash 2_deploy.sh"
