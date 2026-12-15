# WordBoost — İyileştirme Yol Haritası

Canonical çalışma dizini: **bu repo** (`Desktop\WordBoost-main\WordBoost`, remote: `dkeotto/WordBoost`).
Diğer kopyalar (`Desktop\WordBoost`, ZIP üst katmanı) yalnızca referans — üzerlerinde değişiklik yapılmayacak; repo içinden çıkarılacak.

Öncelikler: **Güvenlik > Repo hijyeni > CI/test > Monolit bölme > Veri kalitesi > Gözlem > Frontend**.

Her madde şunları içerir: görev, dosya referansı, etki, tahmini efor, "bitti" kriteri.

---

## Faz 0 — Tek çalışma dizini (30 dk)

- [ ] Repo içindeki mükerrer klasörleri belirle ve repodan çıkar:
      - `WordBoost-main/WordBoost/` içindeki yinelenen `WordBoost/` kopyası iki kez git'e eklenmemeli. `git rm` ile tekilleştir.
- [ ] Karar kaydı: geliştirme bu repoda; ZIP üst katmanı (`WordBoost-main`) ile `Desktop\WordBoost` silinmeli (repo dışında, manuel).
- [ ] `README.md`'deki hatalı dizin referansını düzelt: `cd ydt-kelime` → kök dizin; yerel yapıyı güncel yazar (`npm install && npm start`, frontend `cd ydt-kelime-pratigi && npm run dev`).

**Bitti:** Klasörler net; README yerel kullanım için birebir doğru.

---

## Faz 1 — Güvenlik sertleştirme (yarım gün — EN ÖNCELİKLİ)

### 1.1 Prod'da fail-fast secret
- **Dosya:** `server.js:94` (`SESSION_SECRET`), `server.js:134` (`JWT_SECRET`), `server.js:137-141` (admin secret).
- **İş:** `NODE_ENV=production` veya Railway/Render ortamında `JWT_SECRET`, `SESSION_SECRET` (ve ideal `ADMIN_SECRET`) yoksa veya belirgin zayıfsa **process çıkışı ile açılma**.
- Local'de fallback kalsın ama uyarı basılsın.
- **Bitti:** Prod'da eksik secret ile deploy imkansız; hata mesajı hangi env'in eksik olduğunu söylüyor.

### 1.2 CORS/Socket.IO izin listesi
- **Dosya:** `server.js:969-977` (Socket.IO `origin:"*"`), `server.js:979-992` (`origin: true` + credentials).
- **İş:** `CORS_ORIGINS` env'i (virgüllü liste) + varsayılan olarak `https://wordboost.com.tr`, `https://www.wordboost.com.tr`, `http://localhost:5173`. Dinamik origin fonksiyonuyla uygula.
- **Bitti:** Yanlış origin'den gelen istekler reddediliyor; frontend/canlı site çalıştığı testle doğrulanmış.

### 1.3 Google OAuth & admin
- **Dosya:** `server.js:493-494` (placeholder `GOOGLE_CLIENT_ID_BURAYA`), `server.js:1024-1047` (admin key `===` karşılaştırması).
- **İş:** Prod'da placeholder ile başlama; admin key için `crypto.timingSafeEqual`.
- **Bitti:** Prod log'unda key eksik gözüküyor; admin doğrulaması sabit zamanlı.

### 1.4 Ek kalkanlar
- `express.json({ limit: '50mb' })` → auth'suz yazma endpoint'lerinde daha sıkı limit.
- Tüm `/api/auth/*`, `/api/billing/*` route'larına rate limit uygula (AI'da var, genelini yok).
- Paddle webhook: `PADDLE_ENV=live` iken `sandbox` anahtarı kabul edilmesin.

---

## Faz 2 — Repo hijyeni (1-2 saat)

- [ ] `.gitignore`: `dist/`, `database.db`, `semantic_suggestions.json` (1.3 MB üretim çıktısı), `scratch/`.
- [ ] `git rm -r --cached ydt-kelime-pratigi/dist` + yeniden commit (history'den silmek gerekirse `git filter-repo`; başlangıçta sadece takipi bırak yeterli).
- [ ] `LICENSE` ekle (MIT önerilir — repo şu an lisanssız, herkese açık).
- [ ] `SECURITY.md` içeriğini güncelle (gerçek iletişim, sorumlu ifşa).
- [ ] Versiyon politikası: commit mesajındaki `v1.0.xx` yerine **gerçek `git tag`**; her yayın = tag + changelog.
- [ ] `.env.example` → güncel env'lerle senkron (AI_PROVIDER, CORS_ORIGINS, ADMIN_*).

**Bitti:** Repo boyutu düşer; hiçbir sır/build çıktısı git'te; `npm run lint` temiz.

---

## Faz 3 — CI + Test (1 gün)

### 3.1 Test altyapısı (Vitest + supertest)
- `server.js`'den **bölünmemiş haliyle de** test edilebilir hale getirmek için ilk adım: uygulama fabrikası (`createApp(deps)`) — bkz. Faz 4.
- Öncelikli testler (en değerli 3):
  1. **Paddle webhook imza doğrulama** — `verifyPaddleWebhookSignature` geçerli/geçersiz/eksik imza (`server.js:1074`).
  2. **AI provider seçimi/failover** — `createAiRuntime` env kombinasyonları (`src/modules/ai/createAiProvider.js`).
  3. **Auth + rate limit** — JWT geçerliliği, 401/429 davranışı.
- Eski data-doğrulama scriptleri (`validateData.js`, `semanticChecker*`) test olarak kalibre edilir, uçuş halinde yazılımcı ID'si bağımsız.

### 3.2 GitHub Actions
- `ci.yml` (her push/manual): `npm ci` → `npm run lint` → `npm test` → `npm run build`.
- Secret scan adımı: `gitleaks` (API anahtarları için).
- Git-secrets benzeri kanca: `.env` yanlışlıkla commit'i engelle (repo dışı `.sample` hariç).

**Bitti:** Her push'ta lint+test+build geçiyor; geçmişteki "Restore accidentally deleted..." sınıfı regresyonlar CI'da yakalanıyor.

---

## Faz 4 — Monolit `server.js` bölme (2-4 gün, en riskli refactor)

Hedef: `server.js` (186 KB) davranışı değişmeden modüllere ayrılsın. Taşınan kodda **tek satır mantık değişikliği yapılmadan** önce yeşil test (Faz 3) tutulmalı.

- `src/models/` — `User`, `Word`, `WordStat`, `Room`, `Subscription`, `AiLog`, `AiChatThread`, `ProgressEvent`, `Classroom`, `ClassMembership`, `Assignment`, `AssignmentProgress`, `Announcement`, `CustomDeck`, `ActivityLog` şemaları + `BADGES`, `CHAT_*` sabitleri.
- `src/routes/` — `auth.js` (register/login/verify + Google OAuth), `profile.js`, `words.js`, `ai.js` (yazma/rewrite/sohbet), `billing.js`, `classroom.js`, `admin.js`, `rooms.js` (Socket.IO), `progress.js`.
- `src/middleware/` — `requireAuth`, `requireAdmin`, `rateLimit`, `errorHandler`, `cors`.
- `src/mail/` — transporter + Brevo/Resend/SMTP zinciri (`server.js:1127-1383` bölgesi).
- `src/sockets/` — oda mantığı ve oturum eşleme.
- `src/config.js` — env okuma + fail-fast (Faz 1.1'le ortak).
- `src/app.js` — `createApp()`; `server.js` yalnızca boot (DB bağlantısı + listen).

Sıralama: `src/config` + `src/models` → `src/mail` → `src/middleware` → `src/routes` teker teker, her taşımada commit + test.

**Bitti:** `server.js` < 100 satır (sadece boot); her modül 1 sorumluluk; testler yeşil.

---

## Faz 5 — Veri kalitesi (yarım gün)

- [x] Rozetlerdeki bozuk UTF-8 düzeltildi: `src/constants/badges.js` oluşturuldu (frontend `App.jsx` ile birebir), `src/models/index.js` buradan re-export ediyor. (Kaynak baytlar ASCII `?` idi — kayıplı; frontend kaynağından birebir yeniden yazıldı.)
- [x] CI veri doğrulaması: `scripts/validateWordData.js` (DB'siz) duplicate `termNorm`, boş `meaning`, CEFR enum dışı seviye ve boş `term` kontrolü yapıyor; `npm run data:validate` + CI adımı. Ayrıca `npm run check` artık tüm backend dosyalarını (`scripts/checkSyntax.js`) denetliyor.
- [x] Düzeltme pipeline'ı otomatikleştirildi: `data:scan` (semanticChecker) → `data:corrections` (applyCorrections) → `data:meaning` (`scripts/applyMeaningCorrections.js`, frontend `WORD_MEANING_CORRECTIONS`'ı DB'ye uygular; varsayılan dry-run). `data:pipeline` hepsini zincirler. (DB/`--apply` gerçek `MONGO_URI` gerektirir; dry-run bu ortamda doğrulandı: 336 düzeltme, tümü eşleşiyor.)

**Bitti:** UI'da bozuk Türkçe karakter yok; veri şeması CI'da doğrulanıyor.

---

## Faz 6 — Gözlem & loglama (yarım gün)

- [x] `pino` yapılandırılmış log (`src/lib/logger.js`); `[DEBUG]` console satırları request logger'a dönüştürüldü (5xx→error, /api→info, diğer→debug; prod'da `LOG_LEVEL`/info).
- [x] Request ID middleware (`src/middleware/requestId.js`) — `X-Request-Id` başlığı + `req.id`, log kayıtlarında ve merkezi hata yakalayıcıda.
- [x] `/api/health` MongoDB + mail sağlayıcı durumu + uptime + requestId döndürüyor; ayrıca `/api/health/ready` bağımlılıklar hazır değilse 503.
- [x] Kalıcı hata saklama: `SystemError` modeli + `pushAdminError` best-effort DB yazımı (in-memory `adminErrorLog` korunuyor).

**Bitti:** Prod log dosyası yapılandırılmış; istekler uçtan uca izlenebiliyor.

---

## Faz 7 — Frontend (isteğe bağlı, 1-2 gün)

- [x] `App.jsx` modül ayrımı (kademeli): `BADGES` → `src/constants/badges.js`, `playSound`/`generateOptions` → `src/utils/gameUtils.js`; ayrıca gerçek hatalar giderildi (koşullu Hook çağrısı → güvenlik guard'ı hook'lardan sonraya taşındı; `joinRoom`'daki tanımsız `settled`/`timer`; `DrawRevealGame` `fallbackUrl`).
- [x] AdSense/GDPR: premium-sans-reklam kuralı testi (`tests/premiumDisplay.test.js`, `isUserPremium`/`hasUnlimitedAiClient`) eklendi.
- [x] Build öncesi lint: `build` artık `eslint . && vite build`; 97 hata giderildi (gerçek bug'lar + kullanılmayanlar); React 19'un katı `purity`/`set-state-in-effect` kuralları uyarıya indirildi.

---

## Kabullenilmiş teknik borçlar (şimdilik dokunma)

- Socket.IO oda güvenliği (host doğrulaması bellek üstü `Map`'lerde) — sadece izlenebilir statüde.
- `trust proxy: true` — gerekli (Vercel→Railway), reverse proxy varsayımı dokümante edildi.
- DB indeksleri prod'da `syncIndexes` ile yönetiliyor — Migration sistemi (örn. `migrate-mongo`) sonraki sprint konusu.

---

## Sıralama önerisi

Hafta 1: **Faz 0 + 1** (güvenlik), her biri ayrı commit.
Hafta 2: **Faz 2 + 3** (repo + CI), 3.1 testler Faz 4'e giriş.
Hafta 3-4: **Faz 4** tek başına; paraşüt planı: her modül taşımada rollout edilebilir.

---

## Durum (güncel)

- [x] **Faz 0** — README yerel kurulum dizinleri düzeltildi.
- [x] **Faz 1** — prod fail-fast (SESSION_SECRET/JWT_SECRET), CORS + Socket.IO allowlist, timing-safe admin key (`timingSafeEqualStrings`), global (600/15dk) + auth (50/15dk) rate limit, `express.json` 50mb→5mb, Google OAuth placeholder uyarısı.
- [x] **Faz 2** — `.gitignore` (dist/database.db/semantic_suggestions.json/scratch), `LICENSE` (MIT), `SECURITY.md` (orijinal + sorumlu ifşa, wordboost.team@gmail.com), `nixpacks.toml` build fazı, `git rm --cached`.
- [x] **Faz 3** — Ek bağımlılık yok: Node yerleşik `node:test` ile **25 test yeşil** (açılış/boot smoke testi dahil); `src/lib/paddleSignature.js` taşındı; `.github/workflows/ci.yml` (backend check+test, frontend build, gitleaks). Sapma: Vitest yerine `node:test`; `npm run lint` henüz yok, CI `node --check` kullanıyor.
- [x] **Faz 4** — `server.js` toplam **5220 → 97 satır** (yalnızca boot: DB bağlantısı + Socket.IO + listen + process handler'ları). Taşınanlar: `src/models/index.js`, `src/config.js`, `src/mail/index.js`, `src/middleware/{auth,rateLimiters,requestId}.js`, `src/state.js`, `src/constants/badges.js`, `src/modules/ai/aiRuntime.js`, `src/lib/{paddleSignature,paddleEvents,classCode,randomPassword,aiChatHelpers,roomHelpers,roomState,origins,logger}.js`, `src/routes/{misc,billing,auth,profiles,classes,ai,admin,words,rooms}.js`, `src/sockets/roomSocket.js`, `src/app.js` (`createApp()`). Doğrulama: 83 rota HEAD ile birebir (kayıp yok); `npm ci` + `npm run build` (deploy adımları) ✓; production modda açılış (statik/SPA/CORS) ✓; fail-fast sır kontrolleri ✓; boot smoke testi (`npm test` içinde) auth+billing+misc+profile+classes+ai+admin+rooms uçlarını denetliyor, **30/30 yeşil**. Kabul edilen küçük davranış değişikliği: `DELETE /api/profile` artık `apiLimiter` sonrasında (daha sıkı; işlevsel kayıp yok).
- [x] **Ek bug fix** — `handleUserLeave`: yeni host artık `newHost` (eskiden `username` yazılıyordu).
- [x] **Faz 5** — Rozet UTF-8 onarımı; CI veri doğrulaması (`data:validate`); düzeltme pipeline'ı (`data:pipeline`, dry-run doğrulandı).
- [x] **Faz 6** — pino loglama, request-id, `/api/health` + `/api/health/ready`, kalıcı `SystemError`.
- [x] **Faz 7** — `App.jsx` kademeli modül ayrımı, premium-sans-reklam testi, `build = eslint && vite build` (97 lint hatası giderildi). Not: `App.jsx` içindeki inline view'ların (PracticeView, ProfileView, LeaderboardView vb.) tamamının ayrı dosyalara taşınması isteğe bağlı ileri adım olarak bırakıldı.

Not: Hiçbir commit yapılmadı; tüm değişiklikler çalışma ağacında.

Hafta 5+: Faz 5-6-7 tamamlandı (bkz. yukarı).