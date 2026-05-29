from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, EmailStr


# --- Auth ---
class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: int
    email: str
    rol: str
    tenant_id: int

    class Config:
        from_attributes = True


# --- Lead ---
class LeadOut(BaseModel):
    id: int
    whatsapp_no: Optional[str] = None
    isim: Optional[str] = None
    sicaklik: str
    aciliyet_puani: int
    kriterler: Optional[dict] = None
    durum: str
    son_temas: Optional[datetime] = None
    olusturma: Optional[datetime] = None

    class Config:
        from_attributes = True


class LeadUpdate(BaseModel):
    isim: Optional[str] = None
    sicaklik: Optional[str] = None
    durum: Optional[str] = None


# --- Mesaj ---
class MesajOut(BaseModel):
    id: int
    lead_id: int
    yon: str
    icerik: Optional[str] = None
    bot_yanitladi: bool
    zaman: Optional[datetime] = None

    class Config:
        from_attributes = True


class SendMessageRequest(BaseModel):
    text: str


# --- Conversation ---
class ConversationOut(BaseModel):
    lead: LeadOut
    last_message: Optional[MesajOut] = None
    unread_count: int = 0


# --- Daire ---
class DaireCreate(BaseModel):
    proje_adi: Optional[str] = None
    oda_sayisi: Optional[str] = None
    metrekare: Optional[int] = None
    fiyat: Optional[int] = None
    durum: str = "musait"
    konum: Optional[str] = None
    ozellikler: Optional[dict] = None
    teslim_tarihi: Optional[str] = None


class DaireUpdate(BaseModel):
    proje_adi: Optional[str] = None
    oda_sayisi: Optional[str] = None
    metrekare: Optional[int] = None
    fiyat: Optional[int] = None
    durum: Optional[str] = None
    konum: Optional[str] = None
    ozellikler: Optional[dict] = None
    teslim_tarihi: Optional[str] = None


class DaireOut(BaseModel):
    id: int
    proje_adi: Optional[str] = None
    oda_sayisi: Optional[str] = None
    metrekare: Optional[int] = None
    fiyat: Optional[int] = None
    durum: str
    konum: Optional[str] = None
    ozellikler: Optional[dict] = None
    teslim_tarihi: Optional[str] = None

    class Config:
        from_attributes = True


# --- Bilgi Parcasi ---
class BilgiParcasiOut(BaseModel):
    id: int
    metin: Optional[str] = None
    kaynak: Optional[str] = None

    class Config:
        from_attributes = True


# --- Settings ---
class TenantSettingsOut(BaseModel):
    karsilama_mesaji: Optional[str] = None
    calisma_saatleri: Optional[dict] = None
    handoff_rules: Optional[dict] = None

    class Config:
        from_attributes = True


class TenantSettingsUpdate(BaseModel):
    karsilama_mesaji: Optional[str] = None
    calisma_saatleri: Optional[dict] = None
    handoff_rules: Optional[dict] = None


# --- Dashboard ---
class DashboardStats(BaseModel):
    total_leads: int
    hot_leads: int
    today_conversations: int
    bot_resolution_rate: float


# --- Reports ---
class DailyReport(BaseModel):
    date: str
    count: int


class ResolutionReport(BaseModel):
    date: str
    rate: float
