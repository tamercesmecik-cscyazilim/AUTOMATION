Durum Raporu                                                                                                                                                                           ⧉ In DEPLOY-REHBERI.md

YAPILANLAR (Benim Tamamladıklarım)

┌────────────────────────────┬───────┬───────────────────────────────────────────────────────────────────────────────────────┐                                                                                 
│            Adım            │ Durum │                                         Detay                                         │                                                                                 
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤                                                                                 
│ .env dosyası               │ TAMAM │ DATABASE_URL (Supabase), JWT_SECRET, WHATSAPP_VERIFY_TOKEN, ENCRYPTION_KEY dolduruldu │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ panel/.env.local           │ TAMAM │ NEXT_PUBLIC_API_URL=http://localhost:8000                                             │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ Root .gitignore            │ TAMAM │ venv, .env, node_modules, .next hariç tutuluyor                                       │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ Supabase projesi           │ TAMAM │ Frankfurt (EU Central), ref: jisrthuvpiskbteyunof                                     │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ pgvector uzantısı          │ TAMAM │ v0.8.0 etkin                                                                          │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ 6 tablo + 19 index         │ TAMAM │ Supabase migration ile oluşturuldu (Alembic'e gerek kalmadı)                          │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ HNSW vektör indeksi        │ TAMAM │ bilgi_parcalari.embedding üzerinde cosine similarity                                  │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ İlk tenant + admin         │ TAMAM │ Test Insaat + admin@testinsaat.com / guclu-sifre-123                                  │
├────────────────────────────┼───────┼───────────────────────────────────────────────────────────────────────────────────────┤
│ DEPLOY-REHBERI güncellendi │ TAMAM │ Checklist işaretlendi                                                                 │
└────────────────────────────┴───────┴───────────────────────────────────────────────────────────────────────────────────────┘

  ---
YAPMASI GEREKEN ADIMLAR (Senin Yapacakların)

1. .env'de 2 değeri doldur (Meta ve OpenAI)

WHATSAPP_APP_SECRET=meta_app_secret_buraya   ← Meta App Dashboard > App Settings > Basic
OPENAI_API_KEY=sk-...                        ← platform.openai.com > API Keys

2. Yerel test (backend'i çalıştır)

cd backend
python3.12 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
Tarayıcıda http://localhost:8000/health → {"status":"ok"} göreceksin.

3. GitHub repo oluştur ve push et

cd /Users/tamercesmecik/Desktop/CSC-AI-AUTOMATION
git init
git add .
git commit -m "Initial commit: multi-tenant WhatsApp AI SaaS"
git remote add origin https://github.com/KULLANICI/whatsapp-ai-saas.git
git branch -M main
git push -u origin main

4. Railway'e backend deploy et

1. railway.app → GitHub repo bağla
2. Root Directory: backend
3. Variables'a .env'deki tüm değişkenleri gir
4. Region: EU West

5. Meta WhatsApp webhook ayarı

1. developers.facebook.com → App oluştur (Business tipi)
2. WhatsApp + Webhooks ürünlerini ekle
3. Callback URL: https://RAILWAY-ADRESIN.up.railway.app/webhook
4. Verify Token: eSI3edEwFSmoFti3QGNFOERZ4PJC5z3OcrVPRX5xtNE (aynısı!)
5. messages alanına subscribe ol
6. phone_number_id ve token'ı aldıktan sonra Supabase'de güncelle:
   UPDATE tenants SET phone_number_id='GERCEK_ID', whatsapp_token='GERCEK_TOKEN' WHERE id=1;

6. Vercel'e panel deploy et

1. vercel.com → GitHub repo bağla, Root: panel
2. Environment Variable: NEXT_PUBLIC_API_URL=https://RAILWAY-ADRESIN.up.railway.app
3. Deploy

7. (Opsiyonel) Kendi domain'ini bağla

- api.seninsirketin.com → Railway CNAME
- panel.seninsirketin.com → Vercel CNAME

Hangisinden başlamak istersen söyle, yardım edebilirim.