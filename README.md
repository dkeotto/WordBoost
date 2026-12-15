<div align="center">

<img src="ydt-kelime-pratigi/public/wordboost-logo.png" alt="WordBoost" width="96" />

# WordBoost

**YDT ve YDS için İngilizce kelime pratiği**

[wordboost.com.tr](https://wordboost.com.tr) · [Özellikler](#özellikler) · [Yerelde çalıştırma](#yerelde-çalıştırma) · [Yayın](#yayın)

</div>

---

## Özellikler

- **Kelime kartları:** 7.000+ kelime, CEFR seviyesi ve YDT işaretiyle; Türkçe anlam, ipucu ve örnek cümle
- **Test ve oyunlar:** çoktan seçmeli test, eşleştirme, resim açma, eş anlamlı ve phrasal verb soruları
- **Konuşma pratiği:** kelimeleri dinleyip sesli alıştırma
- **Yapay zekâ:** yazım modu ve sohbet
- **İlerleme:** günlük hedef, aktivite haritası, yanlış yapılan kelimeler, liderlik tablosu
- **Sınıf:** öğretmenler için sınıf kodu, toplu öğrenci ekleme ve sınıf analizi
- **Her cihazda:** telefon, tablet, bilgisayar ve akıllı tahtaya uyumlu arayüz

## Proje yapısı

```
├── server.js              API sunucusunun girişi (Express + Socket.IO)
├── src/                   API: rotalar, modeller, yardımcılar
├── data/                  Kelime verisi (words.js) ve kürasyon girdileri
├── scripts/               Bakım betikleri (kelime derleme, göç, tohumlama, kontroller)
├── tests/                 API testleri (node --test)
├── docs/                  Yayın, e-posta ve yol haritası notları
└── ydt-kelime-pratigi/    Web uygulaması (React + Vite)
```

## Yerelde çalıştırma

Gerekenler: Node.js 20+ ve bir MongoDB bağlantısı.

```bash
# 1) API sunucusu
cp .env.example .env        # değerleri doldurun
npm install
npm run words:seed          # yalnızca boş bir veritabanı için
npm start                   # http://localhost:3000/api/health

# 2) Web uygulaması (ayrı bir terminalde)
cd ydt-kelime-pratigi
npm install
npm run dev                 # http://localhost:5173
```

| Komut | Ne yapar |
| --- | --- |
| `npm test` | API testlerini çalıştırır |
| `npm run check` | Tüm sunucu dosyalarının söz dizimini denetler |
| `npm run data:validate` | Kelime verisini doğrular |
| `npm run words:build` | `data/words.js` dosyasını kürasyon girdilerinden üretir ([ayrıntı](data/word-curation/README.md)) |
| `npm run words:migrate` | Canlı veritabanını `data/words.js` ile eşitler (önce deneme, sonra `--apply`) |

## Yayın

| Parça | Nerede | Not |
| --- | --- | --- |
| Web uygulaması | Vercel | Kök klasör `ydt-kelime-pratigi`; `/api/*` istekleri API'ye aktarılır ([ayrıntı](docs/deploy-vercel.md)) |
| API sunucusu | Railway | `nixpacks.toml` ile derlenir, `node server.js` ile çalışır |
| Veritabanı | MongoDB | |

`main` dalına yapılan her birleştirme canlıya çıkar. Her PR'da GitHub Actions; derleme, testler ve gizli anahtar taramasını çalıştırır.

Ortam değişkenleri `.env.example` ve `ydt-kelime-pratigi/.env.example` dosyalarında açıklanmıştır. Gerçek anahtarlar yalnızca Railway/Vercel ayarlarında durur, depoya eklenmez. Ödeme, yapay zekâ, reklam ve sınıf servislerinin ayrıntıları: [docs/backend.md](docs/backend.md) · E-posta: [docs/email.md](docs/email.md)

## Güvenlik ve lisans

Güvenlik açığı bildirimi için [SECURITY.md](SECURITY.md). Proje [MIT](LICENSE) lisanslıdır; kelime seviyesi kaynaklarının atıfları [data/word-curation/reference](data/word-curation/reference/README.md) içindedir.
