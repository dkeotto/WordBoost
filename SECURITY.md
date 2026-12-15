# Güvenlik Politikası

## Desteklenen sürümler

Aktif olarak `main` dalı ve en son yayınlanan sürüm desteklenir.

## Güvenlik açığı bildirimi

Bir güvenlik açığı keşfettiyseniz **herkese açık issue açmayın**. Bunun yerine
aşağıdaki adrese e-posta gönderin:

- **E-posta:** wordboost.team@gmail.com

Lütfen şunları ekleyin:

- Açığın kısa tanımı ve etki alanı
- Yeniden üretme adımları (PoC)
- Etkilenen sürüm / commit
- Varsa önerdiğiniz çözüm

İlk yanıt için hedefimiz 72 saattir. Doğrulanan açıklar için düzeltme yayınlanana
kadar sorumlu bir açıklama süreci izlenir.

## Kapsam dışı

- Sosyal mühendislik saldırıları
- Hizmet dışı bırakma (DoS) testleri
- Üçüncü taraf servislerin (Google, Paddle, Vercel, Railway) kendi açıkları

---

# Guvenlik notlari

## API anahtarlari ve .env

- **`ydt-kelime/.env` dosyasi git'e eklenmez** (`.gitignore`). Gercek sifreleri burada tut.
- **Railway / Render:** Tum gizli degerleri paneldeki **Variables** bolumune yaz; repoya koyma.
- **Brevo**, GitHub'da public repoda gorunen API anahtarlarini otomatik iptal eder.
- Yeni anahtar urettiginde sadece **Railway Variables** + kendi bilgisayarindaki `.env` guncelle.

## Production'da dotenv

`server.js` icinde Railway veya Render ortaminda **`dotenv` ile dosyadan okuma kapalidir**. Boylece build'e yanlislikla giren `.env` production'da kullanilmaz.

Yerelde calistirirken `RAILWAY_PUBLIC_DOMAIN` olmadigi icin `.env` normal sekilde yuklenir.

## Admin paneli

- `ADMIN_SECRET` (en az 12 karakter) — Railway Variables + yerel `.env`.
- API: isteklere `X-Admin-Key: <ADMIN_SECRET>` header.
- Uygulamada **Yönetim** menüsü; anahtar tarayıcıda `sessionStorage` ile saklanir (sadece o cihaz).
