# API servisleri

Bu not, API sunucusundaki ödeme, yapay zekâ, reklam ve sınıf servislerinin uç noktalarını ve gereken ortam değişkenlerini listeler. Gerçek değerler yalnızca Railway/Vercel ayarlarında veya yerel `.env` dosyasında tutulur, depoya eklenmez.

## Üretim ayarları

- **Railway:** `FRONTEND_URL=https://wordboost.com.tr`; Google ile giriş dönüşü ve e-posta bağlantıları buna göre kurulur.
- **Vercel:** `BACKEND_URL` Railway'deki API'nin kök adresi olmalı.
- **Google ile giriş:** yetkili yönlendirme adresi `https://wordboost.com.tr/api/auth/google/callback` ([deploy-vercel.md](deploy-vercel.md)).

## Ödeme (Paddle Billing)

- Planlar: `GET /api/billing/plans`
- Ödeme bağlantısı (giriş gerekli): `POST /api/billing/paddle/portal-link` → `{ url }`
- Webhook: `POST /api/billing/paddle/webhook` (ham gövde + HMAC imzası; canlıda dışarıdan erişilebilir olmalı)
- Premium bilgisi `GET /api/me` yanıtında döner.

Ortam değişkenleri: `PADDLE_ENV` (`sandbox` | `live`), `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_IDS` (tek satır JSON; okunaklı şablon: [paddle-price-ids.sample.json](paddle-price-ids.sample.json)). Web uygulamasında isteğe bağlı: `VITE_PADDLE_CLIENT_TOKEN` (API anahtarıyla aynı ortamdan).

Haklar: `aiPlus` ömür boyu sınırsız yapay zekâ verir; `premium` ve `classroom` abonelikleri `premiumUntil` tarihini günceller; `classroom` koltuk sayısı alır.

## Yapay zekâ (Anthropic)

- Yazım: `POST /api/ai/write/stream` (SSE)
- Yeniden yazım: `POST /api/ai/rewrite/stream` (SSE)
- Ücretsiz kullanıcıya günde 3 istek; kayıtlar `AiLog` koleksiyonuna maskelenerek yazılır.

Ortam değişkenleri: `ANTHROPIC_API_KEY`, isteğe bağlı `ANTHROPIC_MODEL`. Anthropic projesinde kredi tanımlı olmalı; yoksa API bakiye hatası döner.

## Reklam ve çerez izni

Web uygulaması ortam değişkenleri: `VITE_ADSENSE_CLIENT` ve `VITE_ADSENSE_SLOT_*` (tam liste `ydt-kelime-pratigi/.env.example`). AdSense yalnızca çerez izni verildikten sonra yüklenir; Premium kullanıcılar reklam görmez.

## Sınıf

- Öğretmen: sınıf oluşturma, sınıfları ve öğrencileri listeleme
- Öğrenci: sınıf koduyla katılma
- Toplu öğrenci ekleme: `POST /api/classes/:id/import-csv`
- Sınıf analizi: `GET /api/classes/:id/analytics`
