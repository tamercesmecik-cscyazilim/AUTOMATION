import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, BackgroundTasks
from sqlalchemy import func, case
from sqlalchemy.orm import Session

from app.auth import (
    get_current_tenant_id, get_current_user, hash_password,
    verify_password, create_jwt,
)
from app.database import get_db
from app.models import (
    BilgiParcasi, Daire, Lead, Mesaj, PanelUser, Tenant,
)
from app.rag import upload_document
from app.schemas import (
    BilgiParcasiOut, ConversationOut, DaireCreate, DaireOut, DaireUpdate,
    DailyReport, DashboardStats, LeadOut, LeadUpdate, LoginRequest,
    MesajOut, ResolutionReport, SendMessageRequest, TenantSettingsOut,
    TenantSettingsUpdate, TokenResponse, UserOut,
)
from app.utils import extract_text_from_excel, extract_text_from_pdf
from app.whatsapp import send_text_message

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


# ────────────────────────── AUTH ──────────────────────────

@router.post("/auth/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(PanelUser).filter(PanelUser.email == req.email).first()
    if not user or not verify_password(req.password, user.sifre_hash):
        raise HTTPException(status_code=401, detail="Email veya sifre hatali")
    token = create_jwt(user)
    return TokenResponse(access_token=token)


@router.get("/auth/me", response_model=UserOut)
def me(user: PanelUser = Depends(get_current_user)):
    return user


# ────────────────────────── DASHBOARD ──────────────────────────

@router.get("/dashboard/stats", response_model=DashboardStats)
def dashboard_stats(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    total_leads = db.query(Lead).filter(Lead.tenant_id == tenant_id).count()
    hot_leads = db.query(Lead).filter(
        Lead.tenant_id == tenant_id, Lead.sicaklik == "sicak",
    ).count()

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_conversations = (
        db.query(func.count(func.distinct(Mesaj.lead_id)))
        .filter(Mesaj.tenant_id == tenant_id, Mesaj.zaman >= today_start)
        .scalar() or 0
    )

    total_msgs = db.query(Mesaj).filter(
        Mesaj.tenant_id == tenant_id, Mesaj.yon == "giden",
    ).count()
    bot_msgs = db.query(Mesaj).filter(
        Mesaj.tenant_id == tenant_id, Mesaj.yon == "giden", Mesaj.bot_yanitladi == True,
    ).count()
    rate = (bot_msgs / total_msgs * 100) if total_msgs > 0 else 0.0

    return DashboardStats(
        total_leads=total_leads,
        hot_leads=hot_leads,
        today_conversations=today_conversations,
        bot_resolution_rate=round(rate, 1),
    )


# ────────────────────────── LEADS ──────────────────────────

@router.get("/leads", response_model=list[LeadOut])
def list_leads(
    sicaklik: str | None = None,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    q = db.query(Lead).filter(Lead.tenant_id == tenant_id)
    if sicaklik:
        q = q.filter(Lead.sicaklik == sicaklik)
    return q.order_by(Lead.aciliyet_puani.desc()).all()


@router.get("/leads/{lead_id}", response_model=LeadOut)
def get_lead(
    lead_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")
    return lead


@router.patch("/leads/{lead_id}", response_model=LeadOut)
def update_lead(
    lead_id: int,
    data: LeadUpdate,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(lead, field, value)
    db.commit()
    db.refresh(lead)
    return lead


# ────────────────────────── CONVERSATIONS ──────────────────────────

@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    leads = (
        db.query(Lead)
        .filter(Lead.tenant_id == tenant_id, Lead.durum != "kapandi")
        .order_by(Lead.son_temas.desc())
        .limit(50)
        .all()
    )
    result = []
    for lead in leads:
        last_msg = (
            db.query(Mesaj)
            .filter(Mesaj.lead_id == lead.id)
            .order_by(Mesaj.zaman.desc())
            .first()
        )
        result.append(ConversationOut(
            lead=LeadOut.model_validate(lead),
            last_message=MesajOut.model_validate(last_msg) if last_msg else None,
        ))
    return result


@router.get("/conversations/{lead_id}", response_model=list[MesajOut])
def get_conversation(
    lead_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")
    return (
        db.query(Mesaj)
        .filter(Mesaj.lead_id == lead_id, Mesaj.tenant_id == tenant_id)
        .order_by(Mesaj.zaman.asc())
        .all()
    )


@router.post("/conversations/{lead_id}/send", response_model=MesajOut)
async def agent_send_message(
    lead_id: int,
    req: SendMessageRequest,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")

    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    await send_text_message(tenant, lead.whatsapp_no, req.text)

    msg = Mesaj(
        tenant_id=tenant_id, lead_id=lead.id,
        yon="giden", icerik=req.text, bot_yanitladi=False,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


@router.post("/conversations/{lead_id}/takeover")
def takeover(
    lead_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")
    lead.durum = "insana_devredildi"
    db.commit()
    return {"status": "ok"}


@router.post("/conversations/{lead_id}/release")
def release(
    lead_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(
        Lead.id == lead_id, Lead.tenant_id == tenant_id,
    ).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead bulunamadi")
    lead.durum = "aktif"
    db.commit()
    return {"status": "ok"}


# ────────────────────────── APARTMENTS ──────────────────────────

@router.get("/apartments", response_model=list[DaireOut])
def list_apartments(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    return db.query(Daire).filter(Daire.tenant_id == tenant_id).all()


@router.post("/apartments", response_model=DaireOut)
def create_apartment(
    data: DaireCreate,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    daire = Daire(tenant_id=tenant_id, **data.model_dump())
    db.add(daire)
    db.commit()
    db.refresh(daire)
    return daire


@router.patch("/apartments/{daire_id}", response_model=DaireOut)
def update_apartment(
    daire_id: int,
    data: DaireUpdate,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    daire = db.query(Daire).filter(
        Daire.id == daire_id, Daire.tenant_id == tenant_id,
    ).first()
    if not daire:
        raise HTTPException(status_code=404, detail="Daire bulunamadi")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(daire, field, value)
    db.commit()
    db.refresh(daire)
    return daire


@router.delete("/apartments/{daire_id}")
def delete_apartment(
    daire_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    daire = db.query(Daire).filter(
        Daire.id == daire_id, Daire.tenant_id == tenant_id,
    ).first()
    if not daire:
        raise HTTPException(status_code=404, detail="Daire bulunamadi")
    db.delete(daire)
    db.commit()
    return {"status": "ok"}


# ────────────────────────── KNOWLEDGE BASE ──────────────────────────

@router.get("/knowledge", response_model=list[BilgiParcasiOut])
def list_knowledge(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    return db.query(BilgiParcasi).filter(
        BilgiParcasi.tenant_id == tenant_id,
    ).all()


@router.post("/knowledge/upload")
async def upload_knowledge(
    file: UploadFile = File(...),
    bg: BackgroundTasks = BackgroundTasks(),
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    content = await file.read()
    filename = file.filename or "unknown"

    if filename.endswith(".pdf"):
        raw_text = extract_text_from_pdf(content)
    elif filename.endswith((".xlsx", ".xls")):
        raw_text = extract_text_from_excel(content)
    else:
        raw_text = content.decode("utf-8", errors="ignore")

    count = await upload_document(db, tenant_id, raw_text, filename)
    return {"status": "ok", "chunks": count, "source": filename}


@router.delete("/knowledge/{chunk_id}")
def delete_knowledge(
    chunk_id: int,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    chunk = db.query(BilgiParcasi).filter(
        BilgiParcasi.id == chunk_id, BilgiParcasi.tenant_id == tenant_id,
    ).first()
    if not chunk:
        raise HTTPException(status_code=404, detail="Parca bulunamadi")
    db.delete(chunk)
    db.commit()
    return {"status": "ok"}


# ────────────────────────── SETTINGS ──────────────────────────

@router.get("/settings", response_model=TenantSettingsOut)
def get_settings(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    return tenant


@router.patch("/settings", response_model=TenantSettingsOut)
def update_settings(
    data: TenantSettingsUpdate,
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(tenant, field, value)
    db.commit()
    db.refresh(tenant)
    return tenant


# ────────────────────────── REPORTS ──────────────────────────

@router.get("/reports/daily", response_model=list[DailyReport])
def daily_report(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(days=30)
    rows = (
        db.query(
            func.date(Mesaj.zaman).label("date"),
            func.count(func.distinct(Mesaj.lead_id)).label("count"),
        )
        .filter(Mesaj.tenant_id == tenant_id, Mesaj.zaman >= since)
        .group_by(func.date(Mesaj.zaman))
        .order_by(func.date(Mesaj.zaman))
        .all()
    )
    return [DailyReport(date=str(r.date), count=r.count) for r in rows]


@router.get("/reports/resolution", response_model=list[ResolutionReport])
def resolution_report(
    tenant_id: int = Depends(get_current_tenant_id),
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(days=30)
    rows = (
        db.query(
            func.date(Mesaj.zaman).label("date"),
            func.count(case((Mesaj.bot_yanitladi == True, 1))).label("bot"),
            func.count().label("total"),
        )
        .filter(
            Mesaj.tenant_id == tenant_id,
            Mesaj.yon == "giden",
            Mesaj.zaman >= since,
        )
        .group_by(func.date(Mesaj.zaman))
        .order_by(func.date(Mesaj.zaman))
        .all()
    )
    return [
        ResolutionReport(
            date=str(r.date),
            rate=round(r.bot / r.total * 100, 1) if r.total > 0 else 0.0,
        )
        for r in rows
    ]
