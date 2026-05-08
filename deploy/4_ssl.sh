#!/bin/bash
# ============================================================
# QulayApteka — SSL sertifikat (domain olgach ishlatiladi)
# Ishlatish: sudo bash 4_ssl.sh yourdomain.com
# ============================================================
set -e

DOMAIN=$1

if [ -z "$DOMAIN" ]; then
    echo "❌ Domain kiriting: bash 4_ssl.sh yourdomain.com"
    exit 1
fi

echo ">>> nginx.conf da domain o'rnatish..."
sed -i "s/server_name _;/server_name $DOMAIN www.$DOMAIN;/" /etc/nginx/sites-available/pharmahub
nginx -t && systemctl reload nginx

echo ">>> SSL sertifikat olish..."
certbot --nginx -d $DOMAIN -d www.$DOMAIN

echo ""
echo "✅ SSL tayyor! Sayt: https://$DOMAIN"
echo "Sertifikat avtomatik yangilanadi (certbot timer orqali)"
