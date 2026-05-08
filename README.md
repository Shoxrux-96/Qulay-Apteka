# 💊 QulayApteka — Dorixonalar uchun Boshqaruv Tizimi

> O'zbekiston dorixonalari va dori ishlab chiqaruvchilar uchun maxsus yaratilgan **CRM + Marketplace** platformasi.

---

## 📌 Loyiha Haqida

**QulayApteka** — bu dorixonalar, filiallar, zavod/distribyutorlar va ular o'rtasidagi savdo zanjirini to'liq boshqaruvchi zamonaviy SaaS tizim. Bitta platformada:

- Dorixona savdolarini boshqarish (POS)
- Dori zaxiralarini nazorat qilish
- Zavod → Dorixona B2B marketplace
- Obuna va to'lov tizimi
- Qarz hisobi va hisobotlar

---

## 🖥️ Tech Stack

### Frontend
| Texnologiya | Versiya |
|---|---|
| React | 18.3 |
| TypeScript | 5.8 |
| Vite | 5.4 |
| TailwindCSS | 3.4 |
| Shadcn/UI + Radix UI | — |
| TanStack React Query | 5.83 |
| React Hook Form + Zod | — |
| Recharts | 2.15 |
| Leaflet (xarita) | 1.9 |
| html5-qrcode | 2.3 |
| Supabase JS | 2.95 |

### Backend
| Texnologiya | Versiya |
|---|---|
| FastAPI | 0.115 |
| Python | 3.11+ |
| SQLAlchemy (async) | 2.0 |
| PostgreSQL + asyncpg | — |
| Alembic | 1.14 |
| Pydantic v2 | 2.10 |
| JWT (python-jose) | — |
| Uvicorn | 0.32 |

---

## 🗂️ Loyiha Strukturasi

```
pharmahub/
├── backend/
│   ├── app/
│   │   ├── config.py          # App sozlamalari
│   │   ├── database.py        # Async SQLAlchemy ulanish
│   │   ├── main.py            # FastAPI app, barcha routerlar
│   │   ├── core/
│   │   │   ├── security.py    # JWT, parol hashing
│   │   │   └── deps.py        # Dependency injection
│   │   ├── models/            # 16 ta SQLAlchemy model
│   │   ├── routers/           # 21 ta API router
│   │   ├── schemas/           # Pydantic validation modellari
│   │   └── services/
│   │       └── subscription_scheduler.py
│   ├── alembic/               # DB migratsiyalar
│   ├── requirements.txt
│   └── run.py
├── frontend/
│   ├── src/
│   │   ├── pages/             # 41 ta sahifa
│   │   │   ├── owner/         # Owner panel (13 sahifa)
│   │   │   └── factory/       # Zavod panel (8 sahifa)
│   │   ├── components/        # UI komponentlar
│   │   ├── hooks/             # useAuth, useSubscription
│   │   └── lib/               # API client, utils
│   └── package.json
├── .gitignore
└── README.md
```

---

## 👥 Foydalanuvchi Rollari

| Rol | Vakolat |
|---|---|
| `admin` | To'liq tizim boshqaruvi |
| `owner` | Ko'p dorixona va filiallarni boshqarish |
| `pharmacist` | Savdo, inventar, mijozlar |
| `factory_owner` | Zavod, mahsulot, buyurtmalar |
| `distributor` | Distribyutor panel |
| `customer` | Cheklangan kirish |

---

## ✨ Asosiy Imkoniyatlar

### 🏪 Dorixona Boshqaruvi
- Ko'p dorixona va filiallarni markazdan boshqarish
- Filiallarda alohida inventar va savdo hisobi
- Xodimlarni qo'shish va rollar berish

### 🛒 POS (Savdo Kassasi)
- Real vaqtda savdo operatsiyalari
- QR-kod orqali mahsulot qidirish
- Inventarni avtomatik yangilash

### 🏭 B2B Marketplace
- Zavodlar mahsulotlarini marketplace ga joylashtiradi
- Dorixonalar to'g'ridan-to'g'ri buyurtma beradi
- Komissiya va to'lov nazorati

### 📦 Inventar Boshqaruvi
- Partiya raqami va muddati bo'yicha kuzatuv
- Inventar o'zgarish tarixi (log)
- Zaxira kamayishi haqida ogohlantirish

### 💳 Obuna Tizimi
- Moslashuvchan tarif rejalar
- To'lov tarixi va kvitansiyalar
- To'lanmagan obuna uchun bloklash

### 📊 Hisobotlar va Analitika
- Savdo KPI va daromad hisobotlari
- Mahsulot samaradorligi tahlili
- Excel formatida eksport

### 🗺️ Geolokatsiya
- Dorixona manzilini xaritada ko'rsatish
- Viloyat va tuman bo'yicha filtrlash

### 🔔 Bildirishnomalar
- Buyurtma, to'lov va boshqa hodisalar bo'yicha real vaqt bildirnomalari

---

## 🚀 Ishga Tushirish

### Talablar
- Python 3.11+
- Node.js 18+ yoki Bun
- PostgreSQL 15+

### Backend

```bash
cd backend

# Virtual muhit yaratish
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Kutubxonalarni o'rnatish
pip install -r requirements.txt

# .env faylini sozlash
cp .env.example .env
# .env ichida DATABASE_URL va SECRET_KEY ni o'zgartiring

# Serverni ishga tushirish
python run.py
```

API manzili: `http://localhost:8010`  
Swagger docs: `http://localhost:8010/docs`

### Frontend

```bash
cd frontend

# Paketlarni o'rnatish
npm install
# yoki
bun install

# .env faylini sozlash
cp .env.example .env
# .env ichida VITE_SUPABASE_URL va VITE_SUPABASE_PUBLISHABLE_KEY ni kiriting

# Dev serverni ishga tushirish
npm run dev
```

Frontend manzili: `http://localhost:5173`

---

## ⚙️ Muhit O'zgaruvchilari

### Backend (`backend/.env`)
```env
DATABASE_URL=postgresql+asyncpg://postgres:PASSWORD@localhost:5432/pharmahub
SECRET_KEY=your-super-secret-key-min-32-chars
DEBUG=False
PORT=8010
ACCESS_TOKEN_EXPIRE_MINUTES=60
REFRESH_TOKEN_EXPIRE_DAYS=30
```

### Frontend (`frontend/.env`)
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key
```

---

## 📡 API Endpointlar

| Modul | Prefix |
|---|---|
| Autentifikatsiya | `/api/v1/auth` |
| Foydalanuvchilar | `/api/v1/users` |
| Dorixonalar | `/api/v1/pharmacies` |
| Filiallar | `/api/v1/branches` |
| Zavodlar | `/api/v1/factories` |
| Dorilar | `/api/v1/medicines` |
| Savdolar | `/api/v1/sales` |
| Buyurtmalar | `/api/v1/orders` |
| Marketplace | `/api/v1/marketplace` |
| To'lovlar | `/api/v1/payments` |
| Qarzlar | `/api/v1/debts` |
| Hisobotlar | `/api/v1/reports` |
| Kampaniyalar | `/api/v1/campaigns` |
| Bildirishnomalar | `/api/v1/notifications` |

To'liq API hujjati: `http://localhost:8010/docs`

---

## 🛠️ Ma'lumotlar Bazasi Migratsiyasi

```bash
cd backend

# Yangi migratsiya yaratish
alembic revision --autogenerate -m "description"

# Migratsiyani qo'llash
alembic upgrade head

# Orqaga qaytish
alembic downgrade -1
```

---

## 📄 Litsenziya

Ushbu loyiha xususiy maqsadlarda ishlab chiqilgan. Barcha huquqlar himoyalangan.

---

<div align="center">
  <b>QulayApteka</b> — O'zbekiston dorixonalari uchun
</div>
