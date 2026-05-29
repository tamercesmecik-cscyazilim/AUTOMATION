# Çok Müşterili (Multi-Tenant) WhatsApp AI Sistemi
## Sıfırdan Üretim Kurulumu — Adım Adım Teknik Rehber

> **Hedef:** Birden fazla inşaat firmasına aynı anda hizmet veren, her firmanın kendi WhatsApp numarası + kendi bilgi tabanı + kendi paneli olan, üretime hazır bir SaaS sistem kurmak.
>
> **Bu döküman bir demo değil**, gerçek müşterilere satılabilir bir sistemin kurulum sırasını anlatır. Komutlar ve kod örnekleri başlangıç şablonudur; kendi ortamına uyarlayacaksın.
>
> **Tarih:** Mayıs 2026. WhatsApp/Meta politikaları ve API sürümleri değişir — kuruluma başlarken Meta resmî dokümanından (developers.facebook.com/docs/whatsapp) güncel Graph API sürümünü ve kuralları teyit et. Bu dökümandaki örnekler **Graph API v21.0** baz alınarak yazıldı.

---

## İÇİNDEKİLER

**FAZ 0** — Mimari kararı ve çok müşterili modelin mantığı
**FAZ 1** — Ön gereksinimler (hesaplar, alan adı, araçlar)
**FAZ 2** — Altyapı seçimi: Hazır servisler (önerilen) vs kendi sunucun
**FAZ 3** — Veritabanı + Redis kurulumu (Supabase / Railway veya self-host)
**FAZ 4** — Backend (FastAPI) proje iskeleti
**FAZ 5** — Multi-tenant veri modeli ve tenant yönlendirme
**FAZ 6** — WhatsApp Cloud API kurulumu (Meta App + Tech Provider + Embedded Signup)
**FAZ 7** — Webhook (mesaj alma) ve mesaj gönderme
**FAZ 8** — RAG bilgi tabanı (embedding + pgvector arama + dosya yükleme)
**FAZ 9** — AI cevap motoru (intent, aciliyet skoru, hafıza, handoff)
**FAZ 10** — Asenkron işleme (Redis + arka plan işçisi)
**FAZ 11** — Panel (Next.js) ve kimlik doğrulama
**FAZ 12** — Yayına alma (hazır servise deploy veya Nginx + SSL)
**FAZ 13** — Güvenlik ve KVKK
**FAZ 14** — Test, izleme, bakım
**FAZ 15** — Yeni müşteri ekleme (onboarding) standart süreci

---

# FAZ 0 — Mimari Kararı (En Önemli Bölüm, Atlama)

Çok müşterili sistemde her şey doğru mimariden çıkar. İki temel karar:

### 0.1 WhatsApp tarafında çoklu firma nasıl yönetilir?
Meta'da **bir Meta App'in yalnızca BİR webhook endpoint'i** olabilir. Yani her firmaya ayrı app/webhook açmak ölçeklenmez. Doğru model şudur:

```
          SENİN TEK META APP'İN
                  │
   ┌──────────────┼──────────────┐
   │              │              │
Firma A WABA   Firma B WABA   Firma C WABA
(numara A)     (numara B)     (numara C)
   │              │              │
   └──────────────┴──────────────┘
                  │
        Hepsi AYNI webhook'a düşer
                  │
   Sen payload'daki "phone_number_id" ile
   "bu mesaj hangi firmaya ait?" diye ayırırsın
```

Her firma **kendi WhatsApp Business Account (WABA)** ve numarasını **senin Meta App'ine bağlar**. Tüm firmaların mesajları senin tek webhook'una gelir. Gelen her mesajın içinde `phone_number_id` ve `waba_id` vardır → bunu veritabanında `firma` (tenant) ile eşleştirip doğru firmanın bilgi tabanını/ayarlarını kullanırsın.

Firmaların kendi WABA'larını senin app'ine bağlaması için **Embedded Signup** (Meta'nın gömülü kayıt akışı) kullanılır. Bunun için **Meta Tech Provider / Solution Partner** statüsü ve `whatsapp_business_messaging` + `whatsapp_business_management` izinleri için **App Review (advanced access)** gerekir.

> **Pratik geçiş planı:** İlk 1-2 gerçek müşteride App Review onayı beklerken her firma kendi numarasını manuel olarak senin app'ine ekleyebilir (Meta Business Manager'da partner paylaşımı). 3+ firmaya çıkarken Embedded Signup'ı devreye al. Mimariyi baştan "phone_number_id ile tenant ayırma" üzerine kur ki sonradan değiştirmek gerekmesin.

### 0.2 Veri tarafında izolasyon
Bu rehberde **tek veritabanı + her tabloda `tenant_id` (firma_id) kolonu** modelini kullanacağız (en yaygın, en bakımı kolay SaaS modeli). **Demir kural:** Her sorgu mutlaka `tenant_id` ile filtrelenir; vektör aramada bile. Bir firmanın verisi diğerine asla sızmaz.

### 0.3 Teknoloji yığını ve dağıtım kararı
**Bileşenler (her iki yolda da aynı):**
- **Veritabanı:** PostgreSQL + **pgvector** (hem ilişkisel veri hem vektör arama tek yerde)
- **Backend:** Python 3.12 + **FastAPI**
- **Kuyruk:** Redis + arka plan işçisi (başta opsiyonel)
- **LLM + Embedding:** Bir LLM sağlayıcı API'si (ucuz model) + embedding modeli
- **Panel:** Next.js (React) + Tailwind

**Bu bileşenleri nerede çalıştıracaksın? İki yol var:**

| | **Yol A: Hazır servisler (ÖNERİLEN, hızlı başlangıç)** | **Yol B: Kendi sunucun (VPS)** |
|---|---|---|
| Mantık | Altyapıyı platform yönetir, sen sadece kod push edersin | Linux sunucuyu baştan sona sen yönetirsin |
| DB | **Supabase** (Postgres+pgvector+Auth) veya Neon | Docker'da Postgres+pgvector |
| Backend | **Railway / Render / Fly.io** | Uvicorn + Nginx + systemd |
| Redis | **Upstash** veya platformun Redis'i | Docker'da Redis |
| Panel | **Vercel** | Nginx ile servis |
| SSL/güncelleme/yedek | Otomatik (platform yapar) | Sen yaparsın (Certbot, cron) |
| Maliyet | Başta rahat, büyüyünce pahalı | Başta emek ister, büyüyünce çok ucuz |
| Kime | Hızlı sahaya çıkmak isteyene | Maliyeti kısmak / tam kontrol isteyene |

**Tavsiye:** **Yol A ile başla** (Supabase + Railway + Vercel) → sunucu yönetimiyle hiç uğraşmadan sistemi ayağa kaldır. Müşteri sayın artıp maliyet artınca **Yol B'ye (VPS) geç**. Her şeyi **Docker** ve **standart pgvector** üzerine kurarsan bu geçiş kolay olur (vendor lock-in'den korunursun).

> **KVKK uyarısı (her iki yolda da):** Tüm servislerde/sunucuda **veri bölgesini AB (Frankfurt/Avrupa)** seç. Supabase, Neon, Railway, Render, Vercel hepsi AB bölgesi sunar. Türkiye'deki müşteri verisi için bu hem yasal uyum hem güven açısından kritik.

---

# FAZ 1 — Ön Gereksinimler

Kuruluma başlamadan elinde olması gerekenler:

**Hesaplar:**
1. **Meta Business Manager** hesabı + **işletme doğrulaması** (Business Verification). Birkaç gün–hafta sürebilir, erken başla.
2. **Meta for Developers** hesabı (geliştirici hesabı).
3. **LLM sağlayıcı** hesabı + API key (faturalandırma açık).
4. **Altyapı hesapları** — seçtiğin yola göre:
   - **Yol A (önerilen):** Supabase + Railway (veya Render) + Vercel hesapları. (Hepsinin ücretsiz başlangıç katmanı var; AB bölgesi seç.)
   - **Yol B:** VPS sağlayıcı hesabı (Hetzner / DigitalOcean).
5. **Alan adı** (domain) — örn. `seninsirketin.com`. Yol A'da platformların verdiği hazır adresleri de kullanabilirsin ama kendi domain'in profesyonel durur (`api.seninsirketin.com`, `panel.seninsirketin.com`).

**Yerel araçlar (kendi bilgisayarında):**
- Git, bir kod editörü (VS Code), terminal. (Yol B için ayrıca SSH; Docker Desktop yerel test için faydalı.)

**Bilgi/beceri:** Python temelleri, REST API mantığı, temel SQL. (Yol A'da Linux sunucu yönetimi gerekmez; Yol B'de temel Linux komut satırı lazım. Eksikse her fazda öğrenirsin.)

---

# FAZ 2 — Altyapı Seçimi: Hazır Servisler (Önerilen) vs Kendi Sunucun

**Kendi sunucun olmak zorunda DEĞİL.** 2026'da altyapıyı baştan sona yöneten hazır (managed) platformlar var; Linux güncellemesi, firewall, SSL, yedek gibi işlerle hiç uğraşmazsın, sadece kodunu push edersin. Bu rehber artık **Yol A'yı (hazır servisler)** ana yol olarak anlatır; **Yol B (VPS)** alternatif olarak sonda.

---

## YOL A — Hazır Servisler (önerilen başlangıç)

Üç parça, üç servis: **Supabase** (veritabanı + pgvector + auth), **Railway/Render** (backend + işçi), **Vercel** (panel). WhatsApp zaten Meta'nın bulutunda olduğu için orada da sunucu yok.

### A.1 Supabase kurulumu (veritabanı + pgvector)
1. **supabase.com** → yeni proje oluştur. **Bölge: Frankfurt (EU Central)** seç (KVKK).
2. Proje açılınca **Settings → Database** altından bağlantı dizesini (connection string) al → bu senin `DATABASE_URL`'in olacak.
3. pgvector'ı etkinleştir — Supabase'de **SQL Editor**'a gidip çalıştır:
   ```sql
   create extension if not exists vector;
   ```
4. (Opsiyonel ama faydalı) Panel kullanıcı girişleri için Supabase'in dahili **Auth** özelliğini kullanabilirsin → FAZ 11'de kendi JWT'ini yazmana gerek kalmaz.

> Supabase tek başına FAZ 3'teki Postgres+pgvector işini ve FAZ 11'deki auth işinin büyük kısmını halleder. Self-host Postgres kurmana gerek yok.

### A.2 Redis (Upstash) — başta atlanabilir
Başlangıçta hacim düşükken Redis'i hiç kurma; FastAPI'nin `BackgroundTasks`'ı yeter (FAZ 7). Hacim artınca:
1. **upstash.com** → yeni Redis database, **bölge AB**.
2. Verilen bağlantı dizesini `REDIS_URL` olarak kullan.

### A.3 Backend için Railway (veya Render)
Backend'i ve (sonra) işçiyi burada çalıştıracaksın. İki yol:
- **En kolay:** GitHub repo'na kodunu koy → Railway "Deploy from GitHub" ile otomatik bağlanır, her push'ta yeniden yayınlar.
- **Docker ile:** Repo'ya bir `Dockerfile` koyarsan Railway onu kullanır (taşınabilirlik için önerilir — sonra VPS'e geçişi kolaylaştırır).

Örnek minimal `Dockerfile` (backend için):
```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Railway'de yapılacaklar:
1. Yeni proje → GitHub repo'yu bağla (bölge AB).
2. **Variables** sekmesine `.env` değişkenlerini gir (`DATABASE_URL`, `LLM_API_KEY`, `WHATSAPP_VERIFY_TOKEN` vb.). Bunlar dosya olarak değil platform değişkeni olarak girilir.
3. Deploy ed.  Railway sana otomatik bir HTTPS adres verir (örn. `https://xxx.up.railway.app`) — **SSL otomatik**, Certbot'a gerek yok. Bu adresin `/webhook` ucu Meta'ya verilecek (FAZ 6).
4. İşçi (Celery) gerektiğinde aynı projede ikinci bir "service" olarak eklenir (start komutu: `celery -A worker.celery worker`).

> Render da neredeyse aynı: "Web Service" (backend) + "Background Worker" (işçi) + isteğe bağlı managed Postgres/Redis. Hangisi sana kolay gelirse.

### A.4 Panel için Vercel
1. **vercel.com** → Next.js panel repo'nu bağla.
2. Push edince otomatik build + yayın + HTTPS. Ortam değişkenlerini (backend API adresi, Supabase anahtarları) Vercel panelinden gir.

### A.5 (Opsiyonel) Kendi domain'ini bağlama
Railway ve Vercel, kendi domain'ini bağlamana izin verir:
- `api.seninsirketin.com` → Railway backend'e (CNAME kaydı)
- `panel.seninsirketin.com` → Vercel'e (CNAME kaydı)
- SSL bu domain'ler için de otomatik halledilir.

**Yol A sonucu:** Hiç Linux yönetmeden tüm sistem ayakta. Sıradaki adım için FAZ 4'e (backend kodu) geçebilirsin; FAZ 3'ü Supabase zaten karşıladı.

---

## YOL B — Kendi Sunucun (VPS) [alternatif / ileride maliyet düşürmek için]

Tam kontrol ve düşük maliyet istiyorsan. VPS aldıktan sonra SSH ile bağlan:

```bash
ssh root@SUNUCU_IP
```

Sistemi güncelle ve temel araçları kur:

```bash
apt update && apt upgrade -y
apt install -y git curl ufw fail2ban
```

**Yeni kullanıcı oluştur (root ile çalışma):**

```bash
adduser deploy
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
```

**Güvenlik duvarı:**

```bash
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable
```

Bundan sonra `deploy` kullanıcısıyla bağlan (`ssh deploy@SUNUCU_IP`) ve **FAZ 3 → Yol B**'deki Docker kurulumuna geç.

---

# FAZ 3 — Veritabanı + Redis Kurulumu

## YOL A — Hazır servis (Supabase) kullanıyorsan
**Bu fazı zaten FAZ 2 / A.1'de tamamladın.** Supabase projen var, pgvector etkin, `DATABASE_URL`'in hazır. Redis'i de (gerekince) Upstash'ten alıyorsun. Doğrudan **FAZ 4'e geç.**

Tek hatırlatma — pgvector arama indeksini Supabase SQL Editor'da oluştur (FAZ 8'de tablo açıldıktan sonra):
```sql
CREATE INDEX ON bilgi_parcalari USING hnsw (embedding vector_cosine_ops);
```

---

## YOL B — Kendi sunucunda (VPS) self-host ediyorsan

### 3.1 Docker kurulumu

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker deploy
# Oturumu yenile (logout/login) ki docker'ı sudo'suz kullanabilesin
```

### 3.2 Proje klasörü ve docker-compose

```bash
mkdir ~/whatsapp-saas && cd ~/whatsapp-saas
```

`docker-compose.yml` dosyası oluştur:

```yaml
services:
  db:
    image: pgvector/pgvector:pg16   # pgvector'lı hazır Postgres imajı
    restart: always
    environment:
      POSTGRES_USER: appuser
      POSTGRES_PASSWORD: GUCLU_BIR_SIFRE
      POSTGRES_DB: whatsapp_saas
    volumes:
      - dbdata:/var/lib/postgresql/data
    ports:
      - "127.0.0.1:5432:5432"   # sadece localhost'a aç (güvenlik)

  redis:
    image: redis:7
    restart: always
    ports:
      - "127.0.0.1:6379:6379"

volumes:
  dbdata:
```

Başlat:

```bash
docker compose up -d
docker compose ps   # iki servis de "running" olmalı
```

### 3.3 pgvector uzantısını etkinleştir

```bash
docker compose exec db psql -U appuser -d whatsapp_saas -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

---

> **Her iki yolda da** pgvector sayesinde ayrı bir vektör veritabanına (Pinecone/Qdrant) gerek kalmaz — embedding'leri Postgres'te saklayıp arayacaksın. Bu, multi-tenant'ta işi çok basitleştirir (tek DB, tek backup, tek `tenant_id` filtresi).

---

# FAZ 4 — Backend (FastAPI) Proje İskeleti

### 4.1 Python ortamı
Backend kodunu **kendi bilgisayarında geliştirip GitHub'a push edersin** (Yol A: Railway/Render oradan deploy eder). Yerel ortam:

```bash
mkdir whatsapp-saas && cd whatsapp-saas
python3.12 -m venv venv
source venv/bin/activate     # Windows: venv\Scripts\activate
```

> Yol B (VPS) kullanıyorsan aynı komutları sunucuda çalıştır; gerekirse önce `sudo apt install -y python3.12 python3.12-venv python3-pip`.

### 4.2 Bağımlılıklar

```bash
pip install fastapi uvicorn[standard] sqlalchemy psycopg2-binary \
    pgvector alembic pydantic-settings httpx python-dotenv \
    redis celery passlib[bcrypt] python-jose[cryptography]
```

Ne işe yarar:
- `fastapi` + `uvicorn`: web backend + sunucu
- `sqlalchemy` + `psycopg2`: veritabanı ORM + sürücü
- `pgvector`: vektör tipi desteği
- `alembic`: veritabanı şema göçleri (migration)
- `httpx`: WhatsApp/LLM API'lerine HTTP istekleri
- `redis` + `celery`: asenkron işleme
- `passlib` + `python-jose`: panel kullanıcı şifreleri + JWT token

### 4.3 Önerilen klasör yapısı

```
whatsapp-saas/
├── app/
│   ├── main.py            # FastAPI uygulaması, route'lar
│   ├── config.py          # ayarlar (.env okur)
│   ├── database.py        # DB bağlantısı
│   ├── models.py          # tablolar (SQLAlchemy)
│   ├── tenants.py         # phone_number_id -> firma çözümleme
│   ├── whatsapp.py        # WhatsApp gönder/al fonksiyonları
│   ├── rag.py             # embedding, arama, dosya işleme
│   ├── ai.py              # LLM cevap üretimi, intent, skor
│   ├── webhook.py         # /webhook endpoint'leri
│   ├── panel_api.py       # panelin kullandığı API'ler
│   └── auth.py            # panel girişi, JWT
├── worker.py              # celery işçisi
├── .env                   # gizli anahtarlar (asla git'e koyma)
├── docker-compose.yml
└── requirements.txt
```

### 4.4 `.env` (gizli ayarlar)

```ini
DATABASE_URL=postgresql://appuser:GUCLU_BIR_SIFRE@localhost:5432/whatsapp_saas
REDIS_URL=redis://localhost:6379/0

# WhatsApp (uygulama seviyesi)
WHATSAPP_VERIFY_TOKEN=cok_uzun_rastgele_bir_string
WHATSAPP_APP_SECRET=meta_app_secret_buraya
GRAPH_API_VERSION=v21.0

# LLM
LLM_API_KEY=...
EMBEDDING_API_KEY=...

# Panel
JWT_SECRET=baska_uzun_rastgele_string
```

> **Not:** Firma bazlı WhatsApp erişim token'ı ve `phone_number_id` bilgileri `.env`'de değil, **veritabanında firma kaydında** tutulur (çünkü her firmanın farklıdır). `.env`'de yalnızca senin uygulama geneli sırların olur.

---

# FAZ 5 — Multi-Tenant Veri Modeli ve Tenant Yönlendirme

### 5.1 Tablolar (`app/models.py` özeti)

```python
from sqlalchemy import Column, Integer, BigInteger, String, Text, Boolean, \
    DateTime, ForeignKey, JSON, func
from pgvector.sqlalchemy import Vector
from app.database import Base

class Tenant(Base):                      # = firma
    __tablename__ = "tenants"
    id = Column(Integer, primary_key=True)
    ad = Column(String, nullable=False)
    waba_id = Column(String, index=True)
    phone_number_id = Column(String, unique=True, index=True)  # YÖNLENDİRME ANAHTARI
    whatsapp_token = Column(Text)        # firmaya özel erişim token'ı (şifreli sakla)
    plan = Column(String, default="baslangic")
    karsilama_mesaji = Column(Text)
    calisma_saatleri = Column(JSON)
    aktif = Column(Boolean, default=True)
    olusturma = Column(DateTime, server_default=func.now())

class PanelUser(Base):
    __tablename__ = "panel_users"
    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True)
    email = Column(String, unique=True)
    sifre_hash = Column(String)
    rol = Column(String, default="admin")

class Daire(Base):
    __tablename__ = "daireler"
    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True)
    proje_adi = Column(String)
    oda_sayisi = Column(String)     # "3+1"
    metrekare = Column(Integer)
    fiyat = Column(BigInteger)
    durum = Column(String, default="musait")   # musait / satildi / rezerve
    konum = Column(String)
    ozellikler = Column(JSON)
    teslim_tarihi = Column(String)

class BilgiParcasi(Base):           # RAG için
    __tablename__ = "bilgi_parcalari"
    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True)
    metin = Column(Text)
    kaynak = Column(String)
    embedding = Column(Vector(1536))   # embedding boyutu modele göre değişir

class Lead(Base):                   # müşteri
    __tablename__ = "leads"
    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True)
    whatsapp_no = Column(String, index=True)
    isim = Column(String)
    sicaklik = Column(String, default="soguk")
    aciliyet_puani = Column(Integer, default=0)
    kriterler = Column(JSON)
    durum = Column(String, default="yeni")
    son_temas = Column(DateTime, server_default=func.now())

class Mesaj(Base):
    __tablename__ = "mesajlar"
    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"), index=True)
    lead_id = Column(Integer, ForeignKey("leads.id"), index=True)
    yon = Column(String)            # "gelen" / "giden"
    icerik = Column(Text)
    bot_yanitladi = Column(Boolean, default=True)
    zaman = Column(DateTime, server_default=func.now())
```

### 5.2 Vektör arama için index (hız)

```sql
CREATE INDEX ON bilgi_parcalari
USING hnsw (embedding vector_cosine_ops);
```

### 5.3 Tenant çözümleme (`app/tenants.py`)

Gelen her mesajda `phone_number_id` ile firmayı bul:

```python
def firmayi_bul(db, phone_number_id: str):
    tenant = db.query(Tenant).filter(
        Tenant.phone_number_id == phone_number_id,
        Tenant.aktif == True
    ).first()
    if not tenant:
        raise ValueError(f"Bilinmeyen numara: {phone_number_id}")
    return tenant
```

> Bundan sonra **her** veritabanı sorgusunda `.filter(... .tenant_id == tenant.id)` ekleyeceksin. Bu disiplini hiç bozma.

### 5.4 Şemayı uygula (Alembic)

```bash
alembic init alembic
# alembic.ini ve env.py'yi DATABASE_URL + Base.metadata için ayarla
alembic revision --autogenerate -m "ilk şema"
alembic upgrade head
```

---

# FAZ 6 — WhatsApp Cloud API Kurulumu

### 6.1 Meta App oluşturma
1. **developers.facebook.com** → My Apps → Create App → **Business** tipi.
2. App'e **WhatsApp** ve **Webhooks** ürünlerini ekle.
3. App'i Business Manager hesabına bağla.

### 6.2 Tech Provider / Embedded Signup (çoklu firma için şart)
Birden fazla firmanın kendi WABA'sını senin app'ine bağlaması için:
- App'i **Tech Provider** olarak yapılandır.
- `whatsapp_business_messaging` ve `whatsapp_business_management` izinleri için **App Review** (advanced access) başvurusu yap.
- **Embedded Signup** akışını panele entegre et (Facebook Login for Business + Meta'nın JS SDK'sı). Firma "WhatsApp'ı Bağla" butonuna basınca Meta'nın penceresi açılır, firma kendi numarasını/WABA'sını seçer, onaylar; sen geri dönüşte o firmanın `waba_id`, `phone_number_id` ve erişim token'ını alıp `tenants` tablosuna kaydedersin.

> **Onay beklerken:** İlk müşterilerde Meta Business Manager üzerinden manuel "partner paylaşımı" ile firmanın WABA'sına erişim alabilirsin. Mimari aynı kalır; sadece onboarding manuel olur.

### 6.3 System User Access Token
Geçici token'lar saatlerde dolar. **System User** oluşturup kalıcı token üret (Business Settings → Users → System Users). Embedded Signup kullanıyorsan firma bazlı token'ları o akıştan alırsın.

### 6.4 Webhook'u app'e tanımlama
- Meta App Dashboard → WhatsApp → Configuration → Callback URL: `https://api.seninsirketin.com/webhook`
- Verify Token: `.env`'deki `WHATSAPP_VERIFY_TOKEN` ile aynı.
- **messages** alanına abone ol.
- Endpoint HTTPS olmalı, geçerli SSL sertifikası şart (self-signed kabul edilmez — FAZ 12'de Certbot ile hallederiz).

---

# FAZ 7 — Webhook (Mesaj Alma) ve Mesaj Gönderme

### 7.1 Webhook doğrulama + mesaj alma (`app/webhook.py`)

```python
from fastapi import APIRouter, Request, Response, Query, BackgroundTasks
import hmac, hashlib
from app.config import settings
from app.database import SessionLocal
from app.tenants import firmayi_bul
from app.ai import mesaji_isle

router = APIRouter()

# 1) Doğrulama (Meta GET ile gelir)
@router.get("/webhook")
def dogrula(
    mode: str = Query(alias="hub.mode"),
    token: str = Query(alias="hub.verify_token"),
    challenge: str = Query(alias="hub.challenge"),
):
    if mode == "subscribe" and token == settings.WHATSAPP_VERIFY_TOKEN:
        return Response(content=challenge, media_type="text/plain")
    return Response(status_code=403)

# 2) Mesaj alma (Meta POST ile gelir)
@router.post("/webhook")
async def gelen_mesaj(request: Request, bg: BackgroundTasks):
    raw = await request.body()
    # İmza doğrulama (güvenlik — sahte istekleri engeller)
    imza = request.headers.get("X-Hub-Signature-256", "")
    beklenen = "sha256=" + hmac.new(
        settings.WHATSAPP_APP_SECRET.encode(), raw, hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(imza, beklenen):
        return Response(status_code=403)

    data = await request.json()
    try:
        degisiklik = data["entry"][0]["changes"][0]["value"]
        phone_number_id = degisiklik["metadata"]["phone_number_id"]
        mesajlar = degisiklik.get("messages", [])
        for m in mesajlar:
            gonderen = m["from"]
            metin = m.get("text", {}).get("body", "")
            # Ağır işi arka plana at, Meta'ya HEMEN 200 dön
            bg.add_task(mesaji_isle, phone_number_id, gonderen, metin)
    except (KeyError, IndexError):
        pass  # status update vb. — yok say

    return Response(status_code=200)  # Meta 200 görmezse 7 gün tekrar dener
```

**Kritik kurallar:**
- Meta'ya **hemen 200 dön**, AI cevabını arka planda üret. Yoksa Meta zaman aşımına uğrar ve aynı mesajı tekrar gönderir.
- **İmza doğrulaması** (`X-Hub-Signature-256`) ile sahte webhook isteklerini engelle.

### 7.2 Mesaj gönderme (`app/whatsapp.py`)

```python
import httpx
from app.config import settings

async def mesaj_gonder(tenant, alici_no: str, metin: str):
    url = (f"https://graph.facebook.com/{settings.GRAPH_API_VERSION}"
           f"/{tenant.phone_number_id}/messages")
    headers = {"Authorization": f"Bearer {tenant.whatsapp_token}"}
    payload = {
        "messaging_product": "whatsapp",
        "to": alici_no,
        "type": "text",
        "text": {"body": metin},
    }
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.post(url, json=payload, headers=headers)
        r.raise_for_status()
        return r.json()
```

> Müşteri sana yazdığı için 24 saatlik "servis penceresi" açık → bu cevap **ücretsiz** ve template gerektirmez. Daire kartları için ileride `type: "interactive"` (buton/liste) kullanabilirsin.

---

# FAZ 8 — RAG Bilgi Tabanı

### 8.1 Mantık
Firma bilgileri (broşür PDF, fiyat Excel, SSS) → parçalara böl → embedding → `bilgi_parcalari` tablosuna `tenant_id` ile kaydet. Müşteri soru sorunca → soruyu embed et → o firmanın parçaları içinde en yakınları bul → LLM'e ver.

### 8.2 Dosya işleme ve embedding (`app/rag.py`)

```python
import httpx
from app.config import settings
from app.models import BilgiParcasi

async def embed(metin: str) -> list[float]:
    """Metni vektöre çevirir (embedding API çağrısı)."""
    url = "EMBEDDING_API_URL"
    headers = {"Authorization": f"Bearer {settings.EMBEDDING_API_KEY}"}
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(url, headers=headers,
                              json={"input": metin, "model": "EMBED_MODEL"})
        return r.json()["data"][0]["embedding"]

def parcala(metin: str, boyut=500, ortusme=50) -> list[str]:
    """Uzun metni örtüşmeli parçalara böler."""
    kelimeler = metin.split()
    parcalar, i = [], 0
    while i < len(kelimeler):
        parcalar.append(" ".join(kelimeler[i:i+boyut]))
        i += boyut - ortusme
    return parcalar

async def dosya_yukle(db, tenant_id: int, ham_metin: str, kaynak: str):
    for p in parcala(ham_metin):
        vek = await embed(p)
        db.add(BilgiParcasi(tenant_id=tenant_id, metin=p,
                            kaynak=kaynak, embedding=vek))
    db.commit()
```

> PDF'ten metin çıkarmak için `pypdf`/`pdfplumber`, Excel için `openpyxl`/`pandas` kullan. Daire fiyat listesini ayrıca **yapılandırılmış** (`daireler` tablosu) tut ki bot "satıldı" dairesini önermesin.

### 8.3 Arama (her zaman tenant filtreli!)

```python
async def ilgili_bilgi(db, tenant_id: int, soru: str, k=4) -> str:
    soru_vek = await embed(soru)
    sonuc = db.query(BilgiParcasi).filter(
        BilgiParcasi.tenant_id == tenant_id          # ← İZOLASYON
    ).order_by(
        BilgiParcasi.embedding.cosine_distance(soru_vek)
    ).limit(k).all()
    return "\n\n".join(s.metin for s in sonuc)
```

---

# FAZ 9 — AI Cevap Motoru

### 9.1 Mesajı işleme akışı (`app/ai.py`)

```python
import json, httpx
from app.config import settings
from app.database import SessionLocal
from app.tenants import firmayi_bul
from app.rag import ilgili_bilgi
from app.whatsapp import mesaj_gonder
from app.models import Lead, Mesaj

SISTEM_PROMPT = """Sen {firma} inşaat firmasının WhatsApp satış asistanısın.
SADECE firmanın konut projeleri hakkında bilgi ver, uygun daire öner,
randevu ayarla. Verilen BİLGİ TABANI dışına çıkma; bilmediğini uydurma,
"satış ekibimden teyit edip döneyim" de. Konu dışı sorulara girme.
Kısa, sıcak, profesyonel ol.

BİLGİ TABANI:
{bilgi}

Ayrıca cevabının SONUNA şu JSON'u ekle (kullanıcı görmeyecek, sen ayıracaksın):
<<<{{"intent":"...","aciliyet":0-100,"sicaklik":"sicak|ilik|soguk",
"kriterler":{{}},"insana_devret":false}}>>>"""

async def mesaji_isle(phone_number_id: str, gonderen: str, metin: str):
    db = SessionLocal()
    try:
        tenant = firmayi_bul(db, phone_number_id)

        # Lead bul/oluştur
        lead = db.query(Lead).filter(
            Lead.tenant_id == tenant.id,
            Lead.whatsapp_no == gonderen).first()
        if not lead:
            lead = Lead(tenant_id=tenant.id, whatsapp_no=gonderen)
            db.add(lead); db.commit(); db.refresh(lead)

        # Gelen mesajı kaydet
        db.add(Mesaj(tenant_id=tenant.id, lead_id=lead.id,
                     yon="gelen", icerik=metin)); db.commit()

        # Eğer insana devredilmişse bot susar
        if lead.durum == "insana_devredildi":
            return

        # RAG + son mesajlar (hafıza)
        bilgi = await ilgili_bilgi(db, tenant.id, metin)
        gecmis = db.query(Mesaj).filter(
            Mesaj.lead_id == lead.id).order_by(
            Mesaj.zaman.desc()).limit(10).all()[::-1]

        mesajlar = [{"role": "system",
                     "content": SISTEM_PROMPT.format(firma=tenant.ad, bilgi=bilgi)}]
        for g in gecmis:
            mesajlar.append({
                "role": "user" if g.yon == "gelen" else "assistant",
                "content": g.icerik})

        # LLM çağrısı (ucuz model)
        cevap_ham = await llm_cagir(mesajlar)
        cevap, meta = json_ayikla(cevap_ham)

        # Skoru güncelle
        lead.aciliyet_puani = meta.get("aciliyet", lead.aciliyet_puani)
        lead.sicaklik = meta.get("sicaklik", lead.sicaklik)
        if meta.get("kriterler"):
            lead.kriterler = meta["kriterler"]
        if meta.get("insana_devret"):
            lead.durum = "insana_devredildi"
            # TODO: panele/temsilciye bildirim gönder
        db.commit()

        # Cevabı gönder + kaydet
        await mesaj_gonder(tenant, gonderen, cevap)
        db.add(Mesaj(tenant_id=tenant.id, lead_id=lead.id,
                     yon="giden", icerik=cevap)); db.commit()
    finally:
        db.close()


async def llm_cagir(mesajlar):
    url = "LLM_CHAT_API_URL"
    headers = {"Authorization": f"Bearer {settings.LLM_API_KEY}"}
    payload = {"model": "UCUZ_MODEL", "messages": mesajlar,
               "max_tokens": 600}      # maliyeti sınırla
    async with httpx.AsyncClient(timeout=40) as client:
        r = await client.post(url, json=payload, headers=headers)
        return r.json()["choices"][0]["message"]["content"]


def json_ayikla(ham: str):
    """Cevabın sonundaki <<<...>>> JSON'unu ayırır."""
    if "<<<" in ham:
        govde, _, son = ham.partition("<<<")
        try:
            meta = json.loads(son.replace(">>>", "").strip())
        except json.JSONDecodeError:
            meta = {}
        return govde.strip(), meta
    return ham.strip(), {}
```

**Dikkat noktaları:**
- **Halüsinasyonu engelle:** Fiyat/teslim tarihi gibi kritik bilgide bot uydurmamalı. Prompt'ta "bilmiyorsan teyit edip dön" zorunlu.
- **Maliyet:** `max_tokens` sınırı, ucuz model, mümkünse prompt caching.
- **Çalışma saatleri:** `tenant.calisma_saatleri` dışında "mesai dışındayız, en kısa sürede döneceğiz" gibi farklı davranış kurgulayabilirsin.

---

# FAZ 10 — Asenkron İşleme (Redis + İşçi)

Düşük hacimde FastAPI `BackgroundTasks` yeter. Hacim artınca (aynı anda yüzlerce mesaj) **Celery + Redis** ile sıraya al:

```python
# worker.py
from celery import Celery
from app.config import settings
celery = Celery("tasks", broker=settings.REDIS_URL)

@celery.task
def isle_task(phone_number_id, gonderen, metin):
    import asyncio
    from app.ai import mesaji_isle
    asyncio.run(mesaji_isle(phone_number_id, gonderen, metin))
```

Webhook'ta `bg.add_task(...)` yerine `isle_task.delay(...)` çağırırsın. İşçiyi çalıştır:

```bash
celery -A worker.celery worker --loglevel=info
```

Avantajı: webhook anında 200 döner, yük dengelenir, hata olursa mesaj tekrar denenebilir.

---

# FAZ 11 — Panel (Next.js) ve Kimlik Doğrulama

### 11.1 Backend tarafı: panel API'leri (`app/panel_api.py`)
Her endpoint, giriş yapan kullanıcının `tenant_id`'sini JWT'den alır ve **sadece o firmanın** verisini döner:

```python
@router.get("/api/leads")
def leadler(tenant_id: int = Depends(aktif_tenant)):   # JWT'den gelir
    return db.query(Lead).filter(Lead.tenant_id == tenant_id)\
             .order_by(Lead.aciliyet_puani.desc()).all()
```

> **`aktif_tenant` bağımlılığı** her panel sorgusunda tenant izolasyonunu zorunlu kılar — bir firma asla başkasının verisine erişemez.

### 11.2 Panel ekranları (Next.js)
```bash
npx create-next-app@latest panel   # TypeScript + Tailwind seç
```
Ekranlar:
- **Giriş** (email/şifre → JWT)
- **Gelen kutusu:** canlı konuşmalar, bot cevapları, "ben devralayım" butonu
- **Sıcak müşteriler:** aciliyet skoruna göre sıralı
- **Daire yönetimi:** ekle/düzenle, "satıldı" işaretle (bunu yapınca bilgi tabanını da güncelle)
- **Bilgi tabanı yükleme:** PDF/Excel sürükle-bırak → backend işler → embedding
- **Bot ayarları:** karşılama mesajı, çalışma saatleri, handoff kuralları
- **WhatsApp bağla:** Embedded Signup butonu (firma kendi numarasını bağlar)
- **Raporlar:** günlük konuşma, bot çözüm oranı, randevu sayısı

### 11.3 Auth
- **Yol A:** Supabase Auth'u kullan — kullanıcı kaydı, giriş, şifre sıfırlama hazır gelir, JWT'yi Supabase üretir. Backend'de sadece token'ı doğrulayıp içindeki kullanıcının `tenant_id`'sini okursun. En hızlısı budur.
- **Yol B / bağımsızlık:** Kendi JWT akışını (`passlib` + `python-jose`) yazarsın (FAZ 4'te bu kütüphaneler zaten kurulu).

Her iki durumda da her kullanıcı bir `tenant_id`'ye bağlıdır ve `aktif_tenant` bağımlılığı izolasyonu zorunlu kılar.

---

# FAZ 12 — Yayına Alma

## YOL A — Hazır servise deploy (önerilen)
Bu yolda **SSL, domain ve sunucu yönetimi otomatik**; Nginx/Certbot ile uğraşmazsın.

**Backend (Railway/Render):**
1. Kodunu GitHub'a push et.
2. Railway/Render repo'yu otomatik build edip yayınlar (Dockerfile varsa onu kullanır).
3. Platform sana HTTPS adres verir (örn. `https://xxx.up.railway.app`). **SSL hazır.**
4. Ortam değişkenlerini (`DATABASE_URL`, `LLM_API_KEY`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` vb.) platformun **Variables** panelinden gir.
5. İşçi (Celery) gerekiyorsa aynı projede ikinci servis: start komutu `celery -A worker.celery worker`.
6. Bu adresin `/webhook` ucunu Meta'ya ver (FAZ 6).

**Panel (Vercel):** Push → otomatik build + HTTPS. Ortam değişkenlerini Vercel panelinden gir.

**Kendi domain'in (opsiyonel):** Railway'de `api.seninsirketin.com`, Vercel'de `panel.seninsirketin.com` için CNAME ekle; SSL otomatik.

> Yol A'da bu fazın geri kalanını (Nginx/Certbot) **atla.** FAZ 13'e geç.

---

## YOL B — Kendi sunucunda (Nginx + SSL + domain)

### 12.1 Backend'i servis olarak çalıştır
Uvicorn'u systemd servisi yap (sunucu yeniden başlayınca otomatik kalksın):

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 4
```

### 12.2 Nginx ters proxy

```bash
sudo apt install -y nginx
```

`/etc/nginx/sites-available/api` :

```nginx
server {
    server_name api.seninsirketin.com;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 12.3 SSL (zorunlu — Meta self-signed kabul etmez)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.seninsirketin.com
```

Artık `https://api.seninsirketin.com/webhook` Meta'ya verilebilir. Panel için de `panel.seninsirketin.com` aynı şekilde.

> **DNS:** Domain sağlayıcında `api` ve `panel` için A kayıtlarını sunucu IP'sine yönlendir.

---

# FAZ 13 — Güvenlik ve KVKK

**Güvenlik:**
- Webhook imza doğrulaması (FAZ 7) — zorunlu.
- Veritabanı/Redis erişimi sınırlı olsun: **Yol A'da** managed servisin sadece backend'e erişimine izin ver (bağlantı dizesini gizli tut, herkese açık yapma); **Yol B'de** DB/Redis sadece localhost'a açık (FAZ 3).
- `.env` ve token'lar asla git'e girmez (`.gitignore`). Yol A'da sırları platformun "Variables" panelinde tut, repo'ya koyma.
- Firma WhatsApp token'larını veritabanında **şifreli** sakla (uygulama seviyesi şifreleme).
- Düzenli **yedek**: Yol A'da Supabase otomatik yedek alır (yine de dışa export ayarla); Yol B'de pg_dump cron + dışarı kopya.
- Rate limiting (panel login ve API'lerde).

**KVKK (Türkiye):**
- **Aydınlatma metni:** Müşteri ilk yazınca veya konuşma başında verilerinin işlendiğine dair kısa bilgilendirme/link.
- **Veri işleyen sözleşmesi:** Sen, firma adına veri işliyorsun → her müşteri firmayla sözleşme yap.
- **Veri minimizasyonu:** Bot gereksiz kişisel veri toplamasın (prompt'ta sınırla).
- **Yurt dışı aktarım:** LLM/embedding API'leri yurt dışı olabilir → uyum gerekir. Sağlayıcının "veri eğitimde kullanılmaz / sıfır saklama" seçeneklerini tercih et. Mümkünse AB lokasyonlu altyapı.
- **Silme/saklama:** Müşteri talebinde silme; makul saklama süresi.
- Bu hukuki tavsiye değildir — bir KVKK danışmanı/avukatla netleştir.

---

# FAZ 14 — Test, İzleme, Bakım

**Test:**
- Meta'nın test numarasıyla uçtan uca dene (mesaj gönder → cevap al).
- Çoklu firma testi: 2 farklı `phone_number_id` ile gelen mesajların doğru firmaya yönlendiğini ve verilerin karışmadığını doğrula (en kritik test).
- Edge case: boş mesaj, görsel/ses mesajı, çok uzun mesaj, yazım hataları, konu dışı sorular.
- Halüsinasyon testi: bilgi tabanında olmayan soruya bot "teyit edip dönerim" diyor mu?

**İzleme:**
- Loglama (her webhook, her LLM çağrısı, hatalar).
- Hata izleme (Sentry vb.).
- Maliyet takibi: firma başına LLM token + WhatsApp template harcaması.
- Uptime izleme (webhook ayakta mı?).

**Bakım:**
- Meta Graph API sürüm yükseltmeleri (yılda birkaç kez).
- Meta politika değişiklikleri (özellikle AI bot kuralları).
- Bilgi tabanı güncelliği: "satıldı" daireler bottan düşmeli.
- Düzenli yedek testi (yedek geri yüklenebiliyor mu?).

---

# FAZ 15 — Yeni Müşteri Ekleme (Onboarding) Standart Süreci

Sistem kurulduktan sonra her yeni inşaat firmasını eklemek için tekrarlanabilir süreç:

1. **Hesap:** Firmaya panelde tenant + admin kullanıcı oluştur.
2. **WhatsApp bağlama:** Firma, panelden Embedded Signup ile kendi WABA + numarasını bağlar (veya onay sürecindeysen manuel partner paylaşımı). `phone_number_id`, `waba_id`, token `tenants` tablosuna kaydolur.
3. **Bilgi tabanı:** Firma broşür/fiyat/SSS dosyalarını panelden yükler → otomatik embedding.
4. **Daireler:** Daire envanteri girilir (yapılandırılmış tablo).
5. **Bot ayarları:** Karşılama mesajı, çalışma saatleri, handoff kuralları.
6. **Test:** Firmanın numarasına test mesajı → doğru cevap geliyor mu?
7. **Canlı:** Firma WhatsApp numarasını web sitesi/ilanlarına koyar. Sistem çalışmaya başlar.

> Bu süreç ne kadar otomatik/self-servis olursa, o kadar çok firmaya az emekle ölçeklenirsin. Hedef: yeni firma ekleme = panelden birkaç tık + dosya yükleme.

---

## ÖZET — Kurulum Sırası (Kontrol Listesi)

- [ ] **FAZ 1:** Meta Business + işletme doğrulaması başlat (erken!), LLM + altyapı hesapları (Supabase/Railway/Vercel veya VPS) + domain
- [ ] **FAZ 2:** Altyapı yolunu seç → **Yol A:** Supabase + Railway + Vercel hesapları (AB bölgesi) / **Yol B:** VPS + kullanıcı + firewall
- [ ] **FAZ 3:** Veritabanı → **Yol A:** Supabase pgvector etkin (bitti) / **Yol B:** Docker'da Postgres(pgvector) + Redis
- [ ] **FAZ 4:** FastAPI iskeleti, bağımlılıklar, .env (Yol A'da sırlar platform Variables'ta)
- [ ] **FAZ 5:** Multi-tenant şema (Alembic), tenant çözümleme
- [ ] **FAZ 6:** Meta App + Tech Provider + App Review + Embedded Signup
- [ ] **FAZ 7:** Webhook (imza + 200) + mesaj gönderme
- [ ] **FAZ 8:** RAG (embedding + pgvector arama + dosya yükleme)
- [ ] **FAZ 9:** AI motoru (cevap + intent + skor + hafıza + handoff)
- [ ] **FAZ 10:** Redis + Celery işçisi (Yol A: Upstash; başta atlanabilir)
- [ ] **FAZ 11:** Next.js panel + auth (Yol A: Supabase Auth)
- [ ] **FAZ 12:** Yayına alma → **Yol A:** GitHub push → otomatik deploy + SSL / **Yol B:** Nginx + Certbot SSL + domain
- [ ] **FAZ 13:** Güvenlik + KVKK (her iki yolda da AB bölgesi)
- [ ] **FAZ 14:** Test + izleme
- [ ] **FAZ 15:** Onboarding sürecini standartlaştır

> **En kritik 3 şey:** (1) Meta işletme doğrulaması/App Review uzun sürer — bugün başlat. (2) Her sorguda `tenant_id` filtresi — veri izolasyonu pazarlanamaz bir zorunluluk. (3) Webhook'a anında 200 dön, AI'ı arka planda çalıştır.
