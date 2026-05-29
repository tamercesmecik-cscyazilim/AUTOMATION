from sqlalchemy import (
    Column, Integer, BigInteger, String, Text, Boolean,
    DateTime, ForeignKey, JSON, UniqueConstraint, func,
)
from pgvector.sqlalchemy import Vector

from app.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(Integer, primary_key=True)
    ad = Column(String(255), nullable=False)
    waba_id = Column(String(100), index=True)
    phone_number_id = Column(String(100), unique=True, index=True)
    whatsapp_token = Column(Text)
    plan = Column(String(50), default="baslangic")
    karsilama_mesaji = Column(Text)
    calisma_saatleri = Column(JSON)
    handoff_rules = Column(JSON)
    aktif = Column(Boolean, default=True)
    olusturma = Column(DateTime, server_default=func.now())


class PanelUser(Base):
    __tablename__ = "panel_users"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True, nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    sifre_hash = Column(String(255), nullable=False)
    rol = Column(String(50), default="admin")
    olusturma = Column(DateTime, server_default=func.now())


class Daire(Base):
    __tablename__ = "daireler"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True, nullable=False)
    proje_adi = Column(String(255))
    oda_sayisi = Column(String(20))
    metrekare = Column(Integer)
    fiyat = Column(BigInteger)
    durum = Column(String(50), default="musait")
    konum = Column(String(255))
    ozellikler = Column(JSON)
    teslim_tarihi = Column(String(50))
    olusturma = Column(DateTime, server_default=func.now())


class BilgiParcasi(Base):
    __tablename__ = "bilgi_parcalari"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True, nullable=False)
    metin = Column(Text)
    kaynak = Column(String(255))
    embedding = Column(Vector(1536))


class Lead(Base):
    __tablename__ = "leads"
    __table_args__ = (
        UniqueConstraint("tenant_id", "whatsapp_no", name="uq_tenant_whatsapp"),
    )

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True, nullable=False)
    whatsapp_no = Column(String(20), index=True)
    isim = Column(String(255))
    sicaklik = Column(String(20), default="soguk")
    aciliyet_puani = Column(Integer, default=0)
    kriterler = Column(JSON)
    durum = Column(String(50), default="yeni")
    son_temas = Column(DateTime, server_default=func.now(), onupdate=func.now())
    olusturma = Column(DateTime, server_default=func.now())


class Mesaj(Base):
    __tablename__ = "mesajlar"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True, nullable=False)
    lead_id = Column(Integer, ForeignKey("leads.id"), index=True, nullable=False)
    yon = Column(String(10))
    icerik = Column(Text)
    bot_yanitladi = Column(Boolean, default=True)
    zaman = Column(DateTime, server_default=func.now())
