# Yayina Alma (Deploy) Rehberi - Adim Adim

Bu rehber, gelistirme ortamindan uretime gecis icin gereken tum adimlari detayli anlatir.

---

## ADIM 1: .env Dosyasini Olustur

Backend'in calisabilmesi icin gizli anahtarlarini `.env` dosyasina yazman gerekiyor.

### 1.1 Dosyayi olustur

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/backend
cp .env.example .env
```

Dosya yolu: `/Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/backend/.env`

### 1.2 Her degiskeni doldur

`.env` dosyasini bir editorde ac ve asagidaki degerleri gir:

```ini
# ──────────────── VERITABANI ────────────────
# Supabase'den alacaksin (adim 2'de anlatiliyor)
DATABASE_URL=postgresql://postgres.PROJE_REF:SIFRE@aws-0-eu-central-1.pooler.supabase.com:6543/postgres

# ──────────────── REDIS ────────────────
# Baslangicta bos birak veya Upstash'ten al (opsiyonel)
REDIS_URL=redis://localhost:6379/0

# ──────────────── WHATSAPP ────────────────
# Kendin belirle — Meta webhook dogrulamada kullanilacak
# Terminal'de rastgele olustur:  python3 -c "import secrets; print(secrets.token_urlsafe(32))"
WHATSAPP_VERIFY_TOKEN=BURAYA_RASTGELE_UZUN_STRING

# Meta App Dashboard > App Settings > Basic > App Secret
WHATSAPP_APP_SECRET=META_APP_SECRET_BURAYA

# Meta Graph API surumu
GRAPH_API_VERSION=v21.0

# ──────────────── OPENAI ────────────────
# platform.openai.com > API Keys > Create new secret key
OPENAI_API_KEY=sk-proj-...

# ──────────────── JWT (Panel Girisi) ────────────────
# Kendin belirle:  python3 -c "import secrets; print(secrets.token_urlsafe(48))"
JWT_SECRET=BURAYA_BASKA_RASTGELE_STRING
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=1440

# ──────────────── OPSIYONEL ────────────────
# Sentry hata izleme (bos birakilabilir)
SENTRY_DSN=

# WhatsApp tokenlarini DB'de sifrelemek icin (ileride)
ENCRYPTION_KEY=
```

### 1.3 Rastgele string olusturma (kopyala-yapistir)

Terminalde su komutlari calistir:

```bash
# WHATSAPP_VERIFY_TOKEN icin:
python3 -c "import secrets; print('WHATSAPP_VERIFY_TOKEN=' + secrets.token_urlsafe(32))"

# JWT_SECRET icin:
python3 -c "import secrets; print('JWT_SECRET=' + secrets.token_urlsafe(48))"
```

Cikan degerleri `.env` dosyasina yapistir.

### 1.4 Panel icin .env

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/panel
cp .env.local.example .env.local
```

Dosya yolu: `/Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/panel/.env.local`

Icerigi:
```ini
# Yerel gelistirmede:
NEXT_PUBLIC_API_URL=http://localhost:8000

# Railway'e deploy ettikten sonra:
# NEXT_PUBLIC_API_URL=https://SENIN-RAILWAY-ADRESIN.up.railway.app
```

---

## ADIM 2: Supabase Veritabani Kurulumu

### 2.1 Proje olustur

1. https://supabase.com adresine git, hesap ac/giris yap.
2. **New Project** tikla.
3. Ayarlar:
   - **Name:** `whatsapp-saas` (veya istedigin)
   - **Database Password:** Guclu bir sifre belirle ve **not al** (bir daha gosterilmez)
   - **Region:** `EU Central (Frankfurt)` — **KVKK icin kritik**
   - **Pricing Plan:** Free tier baslangic icin yeter
4. **Create new project** tikla. 1-2 dakika kuruluyor.

### 2.2 Baglanti dizesini al

1. Supabase Dashboard > **Settings** (sol menude dis cark) > **Database**
2. **Connection string** > **URI** sekmesi
3. `postgresql://postgres.xxxxx:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:6543/postgres` seklinde bir URL goreceksin.
4. `[YOUR-PASSWORD]` yerine 2.1'de belirledigin sifreyi yaz.
5. Bu URL'yi `.env` dosyandaki `DATABASE_URL` degerine yapistir.

> **Onemli:** "Transaction" yerine **"Session"** modunu sec (port 5432 yerine 6543). SQLAlchemy session modu ile daha iyi calisir.

### 2.3 pgvector uzantisini etkinlestir


1. Supabase Dashboard > **SQL Editor** (sol menude)
2. Asagidaki SQL'i yapistir ve **Run** tikla:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

Basarili mesaji gormelisin.

---

## ADIM 3: Alembic ile Veritabani Tablolarini Olustur

### 3.1 Python ortamini hazirla

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/backend

# Sanal ortam olustur
python3.12 -m venv venv
source venv/bin/activate

# Bagimliliklari kur
pip install -r requirements.txt
```

### 3.2 Ilk migration'i olustur ve calistir

```bash
# .env dosyasinin dogru oldugundan emin ol
# DATABASE_URL Supabase'e isaret etmeli

# Migration dosyasini olustur
alembic revision --autogenerate -m "ilk sema"

# Tablolari veritabaninda olustur
alembic upgrade head
```

Basarili olursa terminalde suna benzer cikti gorursun:
```
INFO  [alembic.runtime.migration] Running upgrade  -> xxxx, ilk sema
```

### 3.3 pgvector arama indeksini olustur

Supabase SQL Editor'a gidip calistir:

```sql
CREATE INDEX ON bilgi_parcalari USING hnsw (embedding vector_cosine_ops);
```

### 3.4 Ilk admin kullaniciyi olustur

Supabase SQL Editor'da veya Python'da:

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/backend
source venv/bin/activate
python3 -c "
from app.database import SessionLocal
from app.models import Tenant, PanelUser
from app.auth import hash_password

db = SessionLocal()

# Firma olustur
tenant = Tenant(
    ad='Test Insaat',
    phone_number_id='BURAYA_META_PHONE_NUMBER_ID',
    whatsapp_token='BURAYA_META_ACCESS_TOKEN',
    karsilama_mesaji='Merhaba! Size nasil yardimci olabilirim?',
    aktif=True
)
db.add(tenant)
db.commit()
db.refresh(tenant)
print(f'Tenant olusturuldu: id={tenant.id}')

# Panel kullanicisi olustur
user = PanelUser(
    tenant_id=tenant.id,
    email='admin@testinsaat.com',
    sifre_hash=hash_password('guclu-sifre-123'),
    rol='admin'
)
db.add(user)
db.commit()
print(f'Kullanici olusturuldu: {user.email}')
db.close()
"
```

> `phone_number_id` ve `whatsapp_token` degerlerini Meta'dan alacaksin (Adim 5).
> Baslangicta gecici degerler girebilirsin, sonra guncellersin.

### 3.5 Yerel test

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION/backend
source venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

Tarayicida ac: http://localhost:8000/health
`{"status":"ok"}` gormelisin.

API dokumantasyonu: http://localhost:8000/docs (Swagger UI)

---

## ADIM 4: Railway'e Backend Deploy

### 4.1 GitHub repo olustur

```bash
cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION

# Root .gitignore olustur
echo "panel/node_modules/
panel/.next/
backend/venv/
backend/.env
panel/.env.local
__pycache__/
*.pyc
.DS_Store" > .gitignore

# Git baslat
git init
git add .
git commit -m "Initial commit: multi-tenant WhatsApp AI SaaS"
```

GitHub'da yeni repo olustur (ornegin `whatsapp-ai-saas`) ve push et:

```bash
git remote add origin https://github.com/KULLANICI/whatsapp-ai-saas.git
git branch -M main
git push -u origin main
```

### 4.2 Railway projesi olustur

1. https://railway.app adresine git, GitHub ile giris yap.
2. **New Project** > **Deploy from GitHub repo** > repo'nu sec.
3. Railway otomatik olarak Dockerfile'i bulup build edecek.

### 4.3 Railway ayarlari

**Root Directory** ayarla (Railway'in backend klasorunu bulmasi icin):
- Project Settings > **Root Directory** > `backend` yaz

**Environment Variables** ekle (Railway Dashboard > Variables):

| Degisken | Deger |
|----------|-------|
| `DATABASE_URL` | Supabase baglanti dizesi |
| `REDIS_URL` | `redis://localhost:6379/0` (veya Upstash URL) |
| `WHATSAPP_VERIFY_TOKEN` | .env'deki aynisi |
| `WHATSAPP_APP_SECRET` | Meta App Secret |
| `GRAPH_API_VERSION` | `v21.0` |
| `OPENAI_API_KEY` | OpenAI API anahtari |
| `JWT_SECRET` | .env'deki aynisi |
| `JWT_ALGORITHM` | `HS256` |
| `JWT_EXPIRE_MINUTES` | `1440` |

> **Onemli:** `.env` dosyasini Railway'e YUKLEMEZSIN. Degiskenleri tek tek Railway panelinden girersin.

### 4.4 Railway bolge ayari

Railway Dashboard > Project Settings > **Region** > `EU West` sec (Avrupa).

### 4.5 Deploy et

Variables kaydedince Railway otomatik yeniden deploy eder. Deployment sekmesinde loglardan takip et.

Basarili deploy sonrasi Railway sana bir HTTPS adresi verir:
```
https://whatsapp-ai-saas-production-xxxx.up.railway.app
```

Bu adresi not al — Meta webhook ve panel icin kullanacaksin.

### 4.6 Test et

```bash
curl https://SENIN-RAILWAY-ADRESI.up.railway.app/health
# {"status":"ok"} donmeli
```

---

## ADIM 5: Meta WhatsApp Webhook Ayari

### 5.1 Meta App olustur (eger yoksa)

1. https://developers.facebook.com > **My Apps** > **Create App**
2. App type: **Business**
3. App'e **WhatsApp** ve **Webhooks** urunlerini ekle
4. App'i Business Manager hesabina bagla

### 5.2 Webhook URL'ini tanimla

1. Meta App Dashboard > **WhatsApp** > **Configuration**
2. **Callback URL:** `https://SENIN-RAILWAY-ADRESI.up.railway.app/webhook`
3. **Verify Token:** `.env`'deki `WHATSAPP_VERIFY_TOKEN` ile **birebir ayni** degeri gir
4. **Verify and Save** tikla

Meta, Railway'deki `/webhook` GET endpoint'ine istek atar. Dogrulama basarili olursa yesil tik gorursun.

5. **Webhook fields** altinda **messages** kutucugunu isaretle (Subscribe)

### 5.3 Test numarasi ile dene

1. Meta App Dashboard > **WhatsApp** > **API Setup**
2. **Test phone number** bolumunde bir test numarasi var
3. Kendi telefonundan bu test numarasina mesaj gonder
4. Railway loglarindan mesajin geldigini ve islendigini gor

### 5.4 phone_number_id ve token'i al

1. **API Setup** sayfasindaki **Phone number ID**'yi not al
2. **Temporary access token** veya **System User** token'ini al
3. Bu degerleri veritabanindaki `tenants` tablosuna yaz:

```sql
UPDATE tenants
SET phone_number_id = 'GERCEK_PHONE_NUMBER_ID',
    whatsapp_token = 'GERCEK_ACCESS_TOKEN'
WHERE id = 1;
```

> **Kalici token icin:** Meta Business Settings > System Users > yeni System User olustur > `whatsapp_business_messaging` izni ver > Generate Token. Bu token suresi dolmaz.

---

## ADIM 6: Vercel'e Panel Deploy

### 6.1 Vercel hesabi

1. https://vercel.com adresine git, GitHub ile giris yap.

### 6.2 Projeyi import et

1. **Add New** > **Project** > GitHub repo'nu sec
2. **Root Directory** > `panel` yaz (mono-repo oldugu icin)
3. **Framework Preset** otomatik olarak Next.js secilmeli

### 6.3 Environment Variables ekle

Vercel proje ayarlari > **Environment Variables**:

| Degisken | Deger |
|----------|-------|
| `NEXT_PUBLIC_API_URL` | `https://SENIN-RAILWAY-ADRESI.up.railway.app` |

### 6.4 Deploy et

**Deploy** tikla. Vercel build edip yayinlar. Sana bir adres verir:
```
https://whatsapp-ai-saas-panel.vercel.app
```

### 6.5 Test et

1. Tarayicida Vercel adresini ac
2. Login sayfasi gelmeli
3. Adim 3.4'te olusturdugn email/sifre ile giris yap
4. Dashboard'u gormelisin

---

## ADIM 7: Kendi Domain'ini Bagla (Opsiyonel)

### 7.1 DNS kayitlari

Domain saglayicinda (GoDaddy, Namecheap, Cloudflare vb.) su CNAME kayitlarini ekle:

| Tip | Ad | Deger |
|-----|-----|-------|
| CNAME | `api` | `SENIN-RAILWAY-ADRESI.up.railway.app` |
| CNAME | `panel` | `cname.vercel-dns.com` |

### 7.2 Railway'de domain bagla

Railway Dashboard > Settings > **Custom Domain** > `api.seninsirketin.com` ekle

### 7.3 Vercel'de domain bagla

Vercel Dashboard > Settings > **Domains** > `panel.seninsirketin.com` ekle

### 7.4 Meta webhook'u guncelle

Meta App Dashboard > WhatsApp > Configuration > Callback URL'yi guncelle:
```
https://api.seninsirketin.com/webhook
```

> SSL her iki platformda da otomatik. Certbot'a gerek yok.

---

## KONTROL LISTESI

Her adimi tamamladiginda isaretle:

- [x] `.env` dosyasi olusturuldu (`backend/.env`) — Supabase URL, JWT_SECRET, VERIFY_TOKEN, ENCRYPTION_KEY dolduruldu
- [x] `.env.local` dosyasi olusturuldu (`panel/.env.local`)
- [x] Supabase projesi olusturuldu (Frankfurt bolgesi) — jisrthuvpiskbteyunof.supabase.co
- [x] pgvector uzantisi etkinlestirildi (v0.8.0)
- [x] Tablolar olusturuldu (Supabase migration ile — tenants, panel_users, daireler, bilgi_parcalari, leads, mesajlar)
- [x] HNSW indeksi olusturuldu (idx_bilgi_parcalari_embedding)
- [x] Ilk tenant + admin kullanici olusturuldu (admin@testinsaat.com / guclu-sifre-123)
- [x] Root .gitignore olusturuldu
- [ ] Yerel test basarili (`/health` calisiyor) — venv kurulumu + uvicorn calistirmak gerekiyor
- [ ] GitHub repo olusturuldu ve push edildi
- [ ] Railway deploy basarili
- [ ] Railway environment variables girildi
- [ ] Meta App olusturuldu
- [ ] Webhook URL tanimlandi ve dogrulandi (yesil tik)
- [ ] WhatsApp test mesaji gonderildi ve cevap alindi
- [ ] `phone_number_id` ve `whatsapp_token` veritabanina yazildi
- [ ] Vercel deploy basarili
- [ ] Panel giris testi basarili
- [ ] (Opsiyonel) Kendi domain'i baglandi

---

## DOSYA YOLLARI OZETI

| Dosya | Yol | Aciklama |
|-------|-----|----------|
| Backend .env | `backend/.env` | Gizli anahtarlar (git'e EKLEME) |
| Backend .env ornegi | `backend/.env.example` | Sablon (git'te var) |
| Panel .env | `panel/.env.local` | API adresi (git'e EKLEME) |
| Panel .env ornegi | `panel/.env.local.example` | Sablon (git'te var) |
| Dockerfile | `backend/Dockerfile` | Railway build icin |
| Alembic config | `backend/alembic.ini` | Migration ayarlari |
| Requirements | `backend/requirements.txt` | Python bagimliliklari |

---

## SORUN GIDERME

**"Webhook dogrulama basarisiz"**
- `WHATSAPP_VERIFY_TOKEN` degeri `.env` ve Meta panelinde birebir ayni mi?
- Railway deploy basarili mi? (loglardan kontrol et)
- URL sonunda `/webhook` var mi?

**"Database connection refused"**
- `DATABASE_URL` dogru mu? Supabase'den kopyaladigin URL'de sifre dogru mu?
- Supabase proje aktif mi? (Free tier 7 gun inaktiflik sonrasi durdurulabilir)

**"OpenAI API error"**
- `OPENAI_API_KEY` dogru mu? Bakiyeniz var mi?
- platform.openai.com > Billing > kredi kontrol et

**"Panel 401 Unauthorized"**
- Backend URL dogru mu? (`NEXT_PUBLIC_API_URL`)
- Backend CORS ayari acik mi? (main.py'de `allow_origins=["*"]` var)
- JWT_SECRET backend'de ve .env'de ayni mi?

**"Mesaj geliyor ama cevap gitmiyor"**
- `whatsapp_token` veritabaninda dogru mu?
- Token suresi dolmus olabilir — System User token al
- Railway loglarini kontrol et: `app.ai` veya `app.whatsapp` hata veriyor mu?
