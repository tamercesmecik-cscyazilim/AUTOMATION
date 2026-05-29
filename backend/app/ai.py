import json
import logging

from openai import AsyncOpenAI
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models import Lead, Mesaj, Tenant
from app.rag import search_knowledge
from app.tenants import resolve_tenant
from app.whatsapp import send_text_message

logger = logging.getLogger(__name__)

_openai = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

SYSTEM_PROMPT = """Sen {firma} insaat firmasinin WhatsApp satis asistanisin.
SADECE firmanin konut projeleri hakkinda bilgi ver, uygun daire oner,
randevu ayarla. Verilen BILGI TABANI disina cikma; bilmedigini uydurma,
"satis ekibimden teyit edip doneyim" de. Konu disi sorulara girme.
Kisa, sicak, profesyonel ol.

BILGI TABANI:
{bilgi}

Ayrica cevabinin SONUNA su JSON'u ekle (kullanici gormeyecek, sen ayiracaksin):
<<<{{"intent":"...","aciliyet":0-100,"sicaklik":"sicak|ilik|soguk","kriterler":{{}},"insana_devret":false}}>>>"""


async def process_message(phone_number_id: str, sender: str, text: str) -> None:
    db = SessionLocal()
    try:
        tenant = resolve_tenant(db, phone_number_id)

        # Lead bul veya olustur
        lead = db.query(Lead).filter(
            Lead.tenant_id == tenant.id,
            Lead.whatsapp_no == sender,
        ).first()
        if not lead:
            lead = Lead(tenant_id=tenant.id, whatsapp_no=sender)
            db.add(lead)
            db.commit()
            db.refresh(lead)

        # Gelen mesaji kaydet
        db.add(Mesaj(
            tenant_id=tenant.id, lead_id=lead.id,
            yon="gelen", icerik=text,
        ))
        db.commit()

        # Insana devredilmisse bot susar
        if lead.durum == "insana_devredildi":
            return

        # Calisma saatleri kontrolu
        if tenant.calisma_saatleri:
            if not _within_working_hours(tenant):
                await send_text_message(
                    tenant, sender,
                    tenant.karsilama_mesaji or "Mesai saatleri disindayiz. En kisa surede donecegiz.",
                )
                return

        # RAG + gecmis mesajlar
        bilgi = await search_knowledge(db, tenant.id, text)
        gecmis = (
            db.query(Mesaj)
            .filter(Mesaj.lead_id == lead.id)
            .order_by(Mesaj.zaman.desc())
            .limit(10)
            .all()[::-1]
        )

        messages = [
            {"role": "system", "content": SYSTEM_PROMPT.format(firma=tenant.ad, bilgi=bilgi)}
        ]
        for m in gecmis:
            messages.append({
                "role": "user" if m.yon == "gelen" else "assistant",
                "content": m.icerik,
            })

        # LLM cagrisi
        raw_response = await _call_llm(messages)
        reply, meta = _extract_json_metadata(raw_response)

        # Lead skorunu guncelle
        if meta.get("aciliyet") is not None:
            lead.aciliyet_puani = meta["aciliyet"]
        if meta.get("sicaklik"):
            lead.sicaklik = meta["sicaklik"]
        if meta.get("kriterler"):
            lead.kriterler = meta["kriterler"]
        if meta.get("insana_devret"):
            lead.durum = "insana_devredildi"
        if lead.durum == "yeni":
            lead.durum = "aktif"
        db.commit()

        # Cevabi gonder + kaydet
        await send_text_message(tenant, sender, reply)
        db.add(Mesaj(
            tenant_id=tenant.id, lead_id=lead.id,
            yon="giden", icerik=reply,
        ))
        db.commit()

    except Exception:
        logger.exception("Mesaj isleme hatasi: phone=%s sender=%s", phone_number_id, sender)
    finally:
        db.close()


async def _call_llm(messages: list[dict]) -> str:
    response = await _openai.chat.completions.create(
        model="gpt-4o-mini",
        messages=messages,
        max_tokens=600,
    )
    return response.choices[0].message.content


def _extract_json_metadata(raw: str) -> tuple[str, dict]:
    if "<<<" in raw and ">>>" in raw:
        body, _, tail = raw.partition("<<<")
        json_str = tail.split(">>>")[0].strip()
        try:
            meta = json.loads(json_str)
            return body.strip(), meta
        except json.JSONDecodeError:
            pass
    return raw.strip(), {}


def _within_working_hours(tenant: Tenant) -> bool:
    from datetime import datetime
    try:
        import zoneinfo
        tz_name = tenant.calisma_saatleri.get("timezone", "Europe/Istanbul")
        tz = zoneinfo.ZoneInfo(tz_name)
        now = datetime.now(tz)
        days = tenant.calisma_saatleri.get("days", [1, 2, 3, 4, 5])
        if now.isoweekday() not in days:
            return False
        start = tenant.calisma_saatleri.get("start", "09:00")
        end = tenant.calisma_saatleri.get("end", "18:00")
        current_time = now.strftime("%H:%M")
        return start <= current_time <= end
    except Exception:
        return True
