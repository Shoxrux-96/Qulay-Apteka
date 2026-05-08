# QulayApteka — Production Deploy Qo'llanmasi

## Talab qilinadigan server

| Xususiyat | Minimum | Tavsiya (1000+ user) |
|-----------|---------|----------------------|
| CPU | 2 yadro | 4 yadro |
| RAM | 2 GB | 4 GB |
| Disk | 20 GB | 50 GB SSD |
| OS | Ubuntu 22.04 LTS | Ubuntu 22.04 LTS |
| Port | 80, 443, 22 | 80, 443, 22 |

**Bepul/arzon VPS tavsiyalari:** Hetzner CX22 (€4/oy), DigitalOcean Basic $6/oy, Hostinger VPS

---

## 1-qadam — VPS ni sozlash (bir marta)

VPS ga SSH orqali ulanib quyidagini bajaring:

```bash
# Kodni yuklab olish
git clone https://github.com/Shoxrux-96/QulayAPteka-....git /var/www/pharmahub

# Server paketlarini o'rnatish
sudo bash /var/www/pharmahub/deploy/1_setup.sh
```

`1_setup.sh` quyidagilarni o'rnatadi: Python 3.11, Node.js 20, Nginx, PostgreSQL, UFW, Certbot

---

## 2-qadam — Environment fayllarini sozlash

### Backend .env

```bash
# 1. Namunadan nusxa olish
cp /var/www/pharmahub/backend/.env.example /var/www/pharmahub/backend/.env

# 2. Tahrirlash
nano /var/www/pharmahub/backend/.env
```

**Albatta o'zgartiring:**

```bash
# Kuchli parol bilan DB user yarating
sudo -u postgres psql -c "CREATE USER pharmahub WITH PASSWORD 'KuchliParol123!';"
sudo -u postgres psql -c "CREATE DATABASE pharmahub OWNER pharmahub;"

# Tasodifiy SECRET_KEY yaratish
openssl rand -hex 32
```

`.env` fayli to'ldirilgandan so'ng:

```
DEBUG=False
DATABASE_URL=postgresql+asyncpg://pharmahub:KuchliParol123!@localhost:5432/pharmahub
SECRET_KEY=<openssl rand -hex 32 natijasi>
ALLOWED_ORIGINS=["https://qulay-apteka.uz","https://www.qulay-apteka.uz"]
BIND_HOST=127.0.0.1
```

---

## 3-qadam — Deploy qilish

```bash
sudo bash /var/www/pharmahub/deploy/2_deploy.sh
```

Bu skript quyidagilarni bajaradi:
1. Backend `venv` va paketlarni o'rnatadi
2. Frontend ni build qiladi (`npm run build`)
3. Nginx konfiguratsiyasini qo'yadi
4. Systemd service orqali backendni ishga tushiradi (4 worker)

---

## 4-qadam — SSL sertifikat (HTTPS)

**Shart:** domeningizning DNS A-yozuvi VPS IP ga ko'rsatilgan bo'lishi kerak.

```bash
sudo bash /var/www/pharmahub/deploy/4_ssl.sh qulay-apteka.uz
```

Bu Certbot orqali **bepul** Let's Encrypt sertifikat o'rnatadi. Sertifikat 90 kunda avtomatik yangilanadi.

---

## 5-qadam — Xavfsizlik sozlamasi

```bash
sudo bash /var/www/pharmahub/setup-security.sh
```

O'rnatiladi:
- **Fail2ban** — brute force IP bloklash
- **UFW firewall** — faqat 22, 80, 443 ochiq
- **PostgreSQL** — max_connections=300
- **Nginx** — worker_connections=2048

---

## Yangilanish (keyingi deploy)

```bash
sudo bash /var/www/pharmahub/deploy/3_update.sh
```

Git'dan yangi kod oladi, backend va frontendni yangilaydi. Agar xato bo'lsa avvalgi versiyaga avtomatik qaytadi.

---

## Monitoring va diagnostika

### Tizim holati

```bash
# Backend service holati
systemctl status pharmahub-backend

# Barcha loglar (real vaqt)
journalctl -u pharmahub-backend -f

# Nginx xatolar
tail -f /var/log/nginx/pharmahub_error.log

# Backend access log (so'rovlar)
tail -f /var/log/pharmahub/access.log
```

### Bloklangan IPlar

```bash
# Hozirgi bloklangan IPlar
fail2ban-client status nginx-rate-limit
fail2ban-client status nginx-botsearch
fail2ban-client status sshd

# IPni qo'lda blokdan chiqarish
fail2ban-client set nginx-rate-limit unbanip 1.2.3.4
```

### Resurslar

```bash
# CPU va RAM
htop

# DB ulanishlar soni
sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity;"

# Disk
df -h /
```

---

## Zaxira nusxa (Backup)

### Avtomatik kunlik backup (crontab)

```bash
# Backup skriptini yaratish
cat > /usr/local/bin/pharmahub-backup.sh << 'EOF'
#!/bin/bash
DATE=$(date +%Y%m%d)
BACKUP_DIR="/var/backups/pharmahub"
mkdir -p $BACKUP_DIR

# PostgreSQL dump
sudo -u postgres pg_dump pharmahub | gzip > "$BACKUP_DIR/db_$DATE.sql.gz"

# .env fayllar
cp /var/www/pharmahub/backend/.env "$BACKUP_DIR/backend_env_$DATE"

# 30 kundan eski backup larni o'chirish
find $BACKUP_DIR -mtime +30 -delete

echo "Backup tayyor: $BACKUP_DIR/db_$DATE.sql.gz"
EOF

chmod +x /usr/local/bin/pharmahub-backup.sh

# Har kecha soat 02:00 da ishga tushirish
(crontab -l 2>/dev/null; echo "0 2 * * * /usr/local/bin/pharmahub-backup.sh") | crontab -
```

### Backup ni tiklash

```bash
# DB ni tiklash
gunzip < /var/backups/pharmahub/db_20260101.sql.gz | sudo -u postgres psql pharmahub
```

---

## Arxitektura (production da)

```
Internet
    │
    ▼
Cloudflare (ixtiyoriy, bepul DDoS himoya)
    │
    ▼
Nginx :443 (SSL + Rate Limit + Gzip)
    ├──► /api/     ──► FastAPI :8010 (4 gunicorn worker)
    │                       │
    │                       ▼
    │                 PostgreSQL :5432
    │                 (pool: 20 + 40 overflow)
    │
    └──► /         ──► /var/www/pharmahub-frontend (React build)
```

### Komponentlar roli

| Komponent | Rol | Xotira |
|-----------|-----|--------|
| Nginx | Reverse proxy, SSL, cache, rate limit | ~10 MB |
| Gunicorn (4 worker) | HTTP server, process management | ~200 MB |
| FastAPI | API mantiq, auth | worker ichida |
| PostgreSQL | Ma'lumotlar bazasi | ~100 MB + data |

---

## Tez-tez so'raladigan muammolar

### Backend ishga tushmayapti

```bash
journalctl -u pharmahub-backend -n 50 --no-pager
```

Ko'p uchraydigan sabablar:
- `.env` da `SECRET_KEY` o'zgartirilmagan
- `DATABASE_URL` noto'g'ri (parol, DB nomi)
- Port 8010 band

### Nginx 502 Bad Gateway

```bash
# Backend ishlayaptimi?
systemctl is-active pharmahub-backend

# Backend 8010 portida tinglayaptimi?
ss -tlnp | grep 8010
```

### SSL sertifikat yangilanmayapti

```bash
# Qo'lda yangilash
certbot renew --dry-run

# Certbot timer holati
systemctl status certbot.timer
```

---

## Cloudflare (ixtiyoriy, bepul)

Domeningizni Cloudflare ga qo'shsangiz quyidagilarni olasiz:
- Kuchli DDoS himoya (hatto katta hujumlarga qarshi)
- Bepul SSL sertifikat
- Global CDN (sahifa tezroq ochiladi)
- Analytics

**Qo'shish:** cloudflare.com → domeningizni qo'shing → DNS ni Cloudflare ga o'tkazing
