"""
Obuna scheduler:
  - Har oyning oxirgi kuni soat 09:00 → birinchi eslatma
  - Har oyning 1-sanasi soat 09:00  → ikkinchi (yakuniy) eslatma
  - Har oyning 2-sanasi soat 08:00  → to'lamagan pharmacy/factory larni bloklash
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta
from calendar import monthrange

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.pharmacy import Pharmacy
from app.models.factory import Factory
from app.models.notification import Notification

log = logging.getLogger("subscription_scheduler")


# ─────────────────────────────────────────────────────────────────────────────
# Helper: bu oy uchun to'lov qilinganmi?
# ─────────────────────────────────────────────────────────────────────────────

def _is_subscription_active(subscription_end: datetime | None) -> bool:
    if subscription_end is None:
        return False
    now = datetime.now(timezone.utc)
    end = subscription_end if subscription_end.tzinfo else subscription_end.replace(tzinfo=timezone.utc)
    return end >= now


# ─────────────────────────────────────────────────────────────────────────────
# Eslatma yaratish
# ─────────────────────────────────────────────────────────────────────────────

async def _create_notification(
    db: AsyncSession,
    target_type: str,
    target_id: str,
    title: str,
    message: str,
    notif_type: str,
):
    import uuid
    notif = Notification(
        id=str(uuid.uuid4()),
        target_type=target_type,
        target_id=target_id,
        title=title,
        message=message,
        notif_type=notif_type,
    )
    db.add(notif)


# ─────────────────────────────────────────────────────────────────────────────
# 1. Eslatma yuborish
# ─────────────────────────────────────────────────────────────────────────────

async def send_reminders(reminder_level: int):
    """
    reminder_level=1 → oy oxiri (so'nggi kun)
    reminder_level=2 → 1-sana (yakuniy eslatma)
    """
    async with AsyncSessionLocal() as db:
        now = datetime.now(timezone.utc)

        if reminder_level == 1:
            title = "⚠️ Obuna to'lovi eslatmasi"
            message = (
                f"Hurmatli foydalanuvchi, bu oy ({now.strftime('%B %Y')}) obuna to'lovini "
                f"hali amalga oshirmadingiz. Iltimos, oyning 2-sanasigacha to'lovni bajaring, "
                f"aks holda tizimga kirish bloklanadi."
            )
        else:
            title = "🔴 Yakuniy eslatma — ertaga bloklanasiz!"
            message = (
                f"Obuna to'lovi muddati tugayapti! Ertaga (2-sana) soat 08:00 gacha "
                f"to'lovni amalga oshirmasangiz, tizimga kirishingiz avtomatik bloklanadi."
            )

        # Pharmacies — obunasi tugagan yoki yo'q bo'lganlar
        ph_res = await db.execute(
            select(Pharmacy).where(Pharmacy.is_active == True)
        )
        for ph in ph_res.scalars().all():
            if not _is_subscription_active(ph.subscription_end):
                await _create_notification(
                    db, "pharmacy", ph.id, title, message, "warning"
                )
                log.info(f"Reminder({reminder_level}) sent to pharmacy: {ph.name}")

        # Factories — obunasi tugagan yoki yo'q bo'lganlar
        fc_res = await db.execute(
            select(Factory).where(Factory.is_active == True)
        )
        for fc in fc_res.scalars().all():
            if not _is_subscription_active(fc.subscription_end):
                await _create_notification(
                    db, "factory", fc.id, title, message, "warning"
                )
                log.info(f"Reminder({reminder_level}) sent to factory: {fc.name}")

        await db.commit()
        log.info(f"Reminders(level={reminder_level}) sent successfully.")


# ─────────────────────────────────────────────────────────────────────────────
# 2. Bloklash
# ─────────────────────────────────────────────────────────────────────────────

async def block_unpaid():
    """Har oyning 2-sanasi 08:00 da ishga tushadi."""
    async with AsyncSessionLocal() as db:
        now = datetime.now(timezone.utc)

        # Pharmacies
        ph_res = await db.execute(
            select(Pharmacy).where(
                Pharmacy.is_active == True,
                Pharmacy.is_blocked == False,
            )
        )
        blocked_ph = 0
        for ph in ph_res.scalars().all():
            if not _is_subscription_active(ph.subscription_end):
                ph.is_blocked = True
                db.add(ph)
                await _create_notification(
                    db, "pharmacy", ph.id,
                    "🚫 Tizim bloklanди",
                    f"Obuna to'lovi amalga oshirilmagan. Tizimga kirish bloklanди. "
                    f"To'lovni amalga oshiring va administrator bilan bog'laning.",
                    "blocked",
                )
                blocked_ph += 1
                log.warning(f"Pharmacy BLOCKED: {ph.name}")

        # Factories
        fc_res = await db.execute(
            select(Factory).where(
                Factory.is_active == True,
                Factory.is_blocked == False,
            )
        )
        blocked_fc = 0
        for fc in fc_res.scalars().all():
            if not _is_subscription_active(fc.subscription_end):
                fc.is_blocked = True
                db.add(fc)
                await _create_notification(
                    db, "factory", fc.id,
                    "🚫 Tizim bloklanди",
                    f"Obuna to'lovi amalga oshirilmagan. Tizimga kirish bloklanди. "
                    f"To'lovni amalga oshiring va administrator bilan bog'laning.",
                    "blocked",
                )
                blocked_fc += 1
                log.warning(f"Factory BLOCKED: {fc.name}")

        await db.commit()
        log.info(f"Block job done: {blocked_ph} pharmacy, {blocked_fc} factory blocked.")


# ─────────────────────────────────────────────────────────────────────────────
# Vaqt hisoblash
# ─────────────────────────────────────────────────────────────────────────────

def _next_occurrence(day: int, hour: int, minute: int = 0) -> datetime:
    """Kelasi `day`-sana `hour:minute` UTC ni qaytaradi."""
    now = datetime.now(timezone.utc)
    year, month = now.year, now.month

    # Shu oyda shu kun o'tib ketganmi?
    candidate = datetime(year, month, day, hour, minute, tzinfo=timezone.utc)
    if candidate <= now:
        # Kelasi oyga o'tish
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1
        # Oyda shu kun bor ekanini tekshirish (masalan, 28-fevral)
        max_day = monthrange(year, month)[1]
        d = min(day, max_day)
        candidate = datetime(year, month, d, hour, minute, tzinfo=timezone.utc)
    return candidate


def _last_day_of_month_at(hour: int, minute: int = 0) -> datetime:
    """Kelasi oyning oxirgi kuni `hour:minute` UTC ni qaytaradi."""
    now = datetime.now(timezone.utc)
    year, month = now.year, now.month
    last_day = monthrange(year, month)[1]
    candidate = datetime(year, month, last_day, hour, minute, tzinfo=timezone.utc)
    if candidate <= now:
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1
        last_day = monthrange(year, month)[1]
        candidate = datetime(year, month, last_day, hour, minute, tzinfo=timezone.utc)
    return candidate


# ─────────────────────────────────────────────────────────────────────────────
# Asosiy scheduler loop
# ─────────────────────────────────────────────────────────────────────────────

async def run_scheduler():
    """
    Jadval:
      - Oy oxirgi kuni soat 09:00 UTC → reminder 1
      - 1-sana soat 09:00 UTC         → reminder 2
      - 2-sana soat 08:00 UTC         → bloklash
    """
    log.info("Subscription scheduler started.")
    while True:
        now = datetime.now(timezone.utc)

        # Keyingi schedulelangan vaqtlar
        next_last_day   = _last_day_of_month_at(9, 0)    # oy oxiri
        next_first_day  = _next_occurrence(1, 9, 0)       # 1-sana
        next_block_day  = _next_occurrence(2, 8, 0)       # 2-sana

        # Eng yaqin voqeani topamiz
        events = [
            (next_last_day,  "reminder1"),
            (next_first_day, "reminder2"),
            (next_block_day, "block"),
        ]
        events.sort(key=lambda x: x[0])
        next_time, event_name = events[0]

        sleep_seconds = (next_time - now).total_seconds()
        log.info(
            f"Next event: '{event_name}' at {next_time.strftime('%Y-%m-%d %H:%M UTC')} "
            f"(in {sleep_seconds/3600:.1f}h)"
        )

        await asyncio.sleep(max(sleep_seconds, 1))

        # Voqeani bajarish
        try:
            if event_name == "reminder1":
                await send_reminders(1)
            elif event_name == "reminder2":
                await send_reminders(2)
            elif event_name == "block":
                await block_unpaid()
        except Exception as e:
            log.error(f"Scheduler error ({event_name}): {e}", exc_info=True)

        # Bir xil voqea qayta bajarilmasligi uchun 65 soniya kutamiz
        await asyncio.sleep(65)
