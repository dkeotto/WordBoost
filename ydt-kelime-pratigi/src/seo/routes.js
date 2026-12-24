/**
 * SEO için tek kaynak: herkese açık adresler, başlıklar ve açıklamalar.
 * Hem tarayıcıda (applySeo) hem derleme sonrası betikte (scripts/prerenderSeo.mjs)
 * kullanılır; bu yüzden burada tarayıcı API'si kullanılmaz.
 */
import { entryBySlug, wotdSlug, publishedEntries } from "../utils/wordOfTheDay.js";

export const SITE_URL = "https://wordboost.com.tr";
export const SITE_NAME = "WordBoost";
export const OG_IMAGE = `${SITE_URL}/logo.png`;

export const DEFAULT_SEO = {
  path: "/",
  title: "WordBoost — YDT ve YDS İngilizce Kelime Pratiği",
  description:
    "YDT ve YDS için ücretsiz İngilizce kelime pratiği: 7.000+ kelime, eş anlamlılar, phrasal verb'ler, testler, yapay zekâ ile yazma ve ilerleme takibi.",
  changefreq: "weekly",
  priority: "1.0",
};

/** Kelime listesinin seviye/kategori sayfaları: /kelimeler/ydt, /kelimeler/a1 … /kelimeler/c2. */
export const WORD_LEVELS = ["YDT", "A1", "A2", "B1", "B2", "C1", "C2"];

const LEVEL_TEXT = {
  A1: ["A1 İngilizce Kelimeler — Başlangıç Seviyesi Listesi", "başlangıç (A1) seviyesindeki"],
  A2: ["A2 İngilizce Kelimeler — Temel Seviye Listesi", "temel (A2) seviyedeki"],
  B1: ["B1 İngilizce Kelimeler — Orta Seviye Listesi", "orta (B1) seviyedeki"],
  B2: ["B2 İngilizce Kelimeler — Orta Üstü Seviye Listesi", "orta üstü (B2) seviyedeki"],
  C1: ["C1 İngilizce Kelimeler — İleri Seviye Listesi", "ileri (C1) seviyedeki"],
  C2: ["C2 İngilizce Kelimeler — Üst Düzey Listesi", "üst düzey (C2)"],
};

export const WORD_LEVEL_ROUTES = Object.fromEntries(
  WORD_LEVELS.map((lvl) => [
    `words-${lvl.toLowerCase()}`,
    lvl === "YDT"
      ? {
          path: "/kelimeler/ydt",
          title: "YDT Kelimeleri — Sınavda Çıkan İngilizce Kelimeler | WordBoost",
          description:
            "YDT ve YDS sınavlarında çıkan İngilizce kelimelerin Türkçe anlamlı listesi; seviyeleriyle, aranabilir ve sesli.",
          heading: "YDT Kelimeleri",
          lead: "YDT ve YDS kaynaklarında geçen İngilizce kelimeler, Türkçe anlamlarıyla.",
          wordLevel: "YDT",
          changefreq: "weekly",
          priority: "0.9",
        }
      : {
          path: `/kelimeler/${lvl.toLowerCase()}`,
          title: `${LEVEL_TEXT[lvl][0]} | WordBoost`,
          description: `YDT ve YDS'ye hazırlananlar için ${LEVEL_TEXT[lvl][1]} İngilizce kelimeler: Türkçe anlamları ve ipuçlarıyla liste.`,
          heading: `${lvl} Seviyesi İngilizce Kelimeler`,
          lead: `CEFR ${lvl} seviyesindeki İngilizce kelimeler, Türkçe anlamlarıyla.`,
          wordLevel: lvl,
          changefreq: "monthly",
          priority: "0.8",
        },
  ])
);

/**
 * Uygulamadaki görünüm adı (currentView) → adres ve SEO bilgisi.
 * `index: false` olanlar kişiye özeldir: adresleri vardır ama site haritasına
 * girmez ve arama motorlarına "noindex" denir.
 * Bilgi sayfasının sekmeleri (about, privacy, terms) kendi adreslerini alır.
 */
export const SEO_ROUTES = {
  practice: DEFAULT_SEO,
  test: {
    path: "/test",
    title: "İngilizce Kelime Testi — YDT ve YDS | WordBoost",
    description:
      "Seviyene göre çoktan seçmeli İngilizce kelime testi çöz; doğru ve yanlışlarını gör, eksik kelimelerini tekrar et.",
    changefreq: "weekly",
    priority: "0.9",
  },
  synonyms: {
    path: "/synonyms",
    title: "Eş Anlamlı Kelimeler Testi — YDT Synonyms | WordBoost",
    description:
      "YDT ve YDS'de çıkan eş anlamlı (synonym) kelimeleri soru soru çalış: seviye seç, en yakın anlamı bul.",
    changefreq: "weekly",
    priority: "0.8",
  },
  "phrasal-verbs": {
    path: "/phrasal-verbs",
    title: "Phrasal Verb Testi — YDT ve YDS | WordBoost",
    description:
      "Sınavlarda sık çıkan phrasal verb'leri anlamlarıyla çalış; testlerle pekiştir, favorilerine ekle.",
    changefreq: "weekly",
    priority: "0.8",
  },
  speaking: {
    path: "/speaking",
    title: "İngilizce Konuşma Pratiği — Telaffuz | WordBoost",
    description:
      "Kelimeleri dinle, sesli söyle ve telaffuzunu geliştir: kelime, eş anlamlı ve phrasal verb modlarıyla konuşma pratiği.",
    changefreq: "monthly",
    priority: "0.7",
  },
  "matching-game": {
    path: "/matching",
    title: "Kelime Eşleştirme Oyunu — İngilizce Türkçe | WordBoost",
    description:
      "İngilizce kelimeleri Türkçe anlamlarıyla eşleştir; süreye karşı oyna, kelime hazineni eğlenerek geliştir.",
    changefreq: "monthly",
    priority: "0.7",
  },
  "draw-reveal": {
    path: "/draw",
    title: "Resim Bulmaca — İngilizce Kelime Oyunu | WordBoost",
    description:
      "İngilizce kelimeleri bil, gizli tablonun parçalarını aç: üç zorluk seviyesi ve ünlü tablolardan oluşan bir koleksiyon.",
    changefreq: "monthly",
    priority: "0.6",
  },
  "word-list": {
    path: "/kelimeler",
    title: "YDT ve YDS Kelime Listesi — Anlamlarıyla | WordBoost",
    description:
      "YDT ve YDS için İngilizce kelime listesi: Türkçe anlamlar, seviyeler ve sesli telaffuz, alfabetik ve aranabilir.",
    changefreq: "weekly",
    priority: "0.9",
  },
  ...WORD_LEVEL_ROUTES,
  "word-of-the-day": {
    path: "/gunun-kelimesi",
    title: "Günün Kelimesi — Her Gün Bir YDT Kelimesi | WordBoost",
    description:
      "Her gün özenle seçilmiş bir YDT/YDS kelimesi: Türkçe anlamı, örnek cümleler, sık kalıplar, akılda tutma ipucu ve mini soru.",
    changefreq: "daily",
    priority: "0.8",
  },
  "synonyms-list": {
    path: "/kelimeler/synonyms",
    title: "Eş Anlamlı Kelimeler Listesi — YDT Synonyms | WordBoost",
    description:
      "YDT ve YDS'de sık çıkan eş anlamlı kelime çiftlerinin listesi; ara, dinle ve favorilerine ekle.",
    changefreq: "monthly",
    priority: "0.8",
  },
  "phrasal-list": {
    path: "/kelimeler/phrasal",
    title: "Phrasal Verbs Listesi — Anlamlarıyla | WordBoost",
    description:
      "YDT ve YDS için phrasal verb listesi: Türkçe anlamları ve örnekleriyle, aranabilir ve sesli.",
    changefreq: "monthly",
    priority: "0.8",
  },
  "ai-writing": {
    path: "/ai-writing",
    title: "Yapay Zekâ ile İngilizce Yazma — WordBoost",
    description:
      "Yapay zekâ ile İngilizce paragraf yaz, metnini netleştir, kısalt ya da daha doğal hâle getir.",
    changefreq: "monthly",
    priority: "0.6",
  },
  "ai-chat": {
    path: "/ai-chat",
    title: "Yapay Zekâ ile İngilizce Sohbet — WordBoost",
    description:
      "Yapay zekâ ile İngilizce sohbet ederek pratik yap; kelime, dilbilgisi ve sınav sorularını sor.",
    changefreq: "monthly",
    priority: "0.6",
  },
  leaderboard: {
    path: "/leaderboard",
    title: "Liderlik Tablosu — WordBoost",
    description: "WordBoost'ta en çok kelime çalışanlar: seriler, puanlar ve kullanıcı arama.",
    changefreq: "daily",
    priority: "0.5",
  },
  collection: {
    path: "/koleksiyon",
    title: "Tablo Koleksiyonum — WordBoost",
    description: "Resim bulmacada kazandığın tablolar, nadirlikleri ve koleksiyon değerin.",
    index: false,
  },
  dashboard: {
    path: "/dashboard",
    title: "İlerleme Paneli — WordBoost",
    description: "Günlük hedefin, aktivite haritan ve haftalık başarın tek ekranda.",
    index: false,
  },
  favorites: {
    path: "/favorites",
    title: "Favorilerim — WordBoost",
    description: "Favorilere eklediğin kelimeler, eş anlamlılar ve phrasal verb'ler.",
    index: false,
  },
  "wrong-words": {
    path: "/wrong-words",
    title: "Yanlış Yaptığım Kelimeler — WordBoost",
    description: "Testlerde yanlış yaptığın kelimeleri tekrar et.",
    index: false,
  },
  profile: {
    path: "/profile",
    title: "Profilim — WordBoost",
    description: "Profil bilgilerin, rozetlerin ve istatistiklerin.",
    index: false,
  },
  "room-menu": {
    path: "/room",
    title: "Oda Oluştur veya Katıl — WordBoost",
    description: "Arkadaşlarınla aynı odada kelime çalış.",
    index: false,
  },
  room: {
    path: "/room",
    title: "Oda — WordBoost",
    description: "Arkadaşlarınla aynı odada kelime çalış.",
    index: false,
  },
  classroom: {
    path: "/classroom",
    title: "Öğretmenler için Sınıf — WordBoost",
    description:
      "Öğrencilerinizi sınıfa davet edin, kelime ödevleri verin ve her öğrencinin ilerlemesini tek panelden takip edin.",
    changefreq: "monthly",
    priority: "0.7",
  },
  pricing: {
    path: "/pricing",
    title: "Fiyatlandırma — WordBoost Premium, AI+ ve Sınıf Planları",
    description:
      "WordBoost planlarını karşılaştırın: reklamsız paket, Premium, yapay zekâ destekli AI+ ve öğretmenler için sınıf lisansı.",
    changefreq: "monthly",
    priority: "0.8",
  },
  "site-info": {
    path: "/bilgi",
    title: "WordBoost Nedir? — Özellikler ve Sık Sorulanlar",
    description:
      "WordBoost ile YDT/YDS kelime çalışması nasıl yapılır: flashcard, test, eş anlamlılar, phrasal verb'ler, konuşma pratiği ve sınıf yönetimi.",
    changefreq: "monthly",
    priority: "0.7",
  },
  about: {
    path: "/about",
    title: "Hakkımızda — WordBoost",
    description: "WordBoost'u kimler, neden yapıyor: YDT ve YDS'ye hazırlananlar için ücretsiz kelime pratiği.",
    changefreq: "yearly",
    priority: "0.4",
  },
  privacy: {
    path: "/privacy",
    title: "Gizlilik Politikası — WordBoost",
    description: "WordBoost'un kişisel verileri nasıl topladığı, kullandığı ve koruduğu.",
    changefreq: "yearly",
    priority: "0.3",
  },
  terms: {
    path: "/terms",
    title: "Kullanım Şartları — WordBoost",
    description: "WordBoost hizmetinin kullanım şartları ve koşulları.",
    changefreq: "yearly",
    priority: "0.3",
  },
};

/** Bilgi sayfasının sekmeleri; ilki (features) /bilgi adresini kullanır. */
export const SITE_INFO_TABS = ["features", "about", "privacy", "terms"];

/** Eski veya kısa adresler → asıl adres. */
const PATH_ALIASES = { "/info": "/bilgi", "/resim": "/draw" };

/**
 * Görünüm + alt seçim → SEO_ROUTES anahtarı.
 * Alt seçim: bilgi sayfasında sekme (about, privacy, terms), kelime listesinde seviye (YDT, A1 … C2).
 */
const WOTD_BASE = "/gunun-kelimesi";

/** Tek bir Günün Kelimesi sayfasının adresi ve başlıkları; bilinmeyen kelime için null. */
export function wotdRoute(slug) {
  const entry = entryBySlug(slug);
  if (!entry) return null;
  const s = wotdSlug(entry.term);
  return {
    path: `${WOTD_BASE}/${s}`,
    title: `${entry.term} ne demek? Anlamı, örnek cümleler ve YDT ipuçları | WordBoost`,
    description: `${entry.term}: ${entry.tr}. Örnek cümleler, sık kalıplar, eş anlamlılar, akılda tutma ipucu ve YDT notu.`,
    changefreq: "monthly",
    priority: "0.6",
    wotdSlug: s,
  };
}

/** Site haritası için bugüne kadar yayımlanmış Günün Kelimesi sayfaları. */
export function wotdSitemapEntries(todayKey) {
  return publishedEntries(todayKey).map((e) => wotdRoute(e.term));
}

const PROFILE_BASE = "/profile";

/** Bir kullanıcının profil adresi: /profile/<kullanıcı adı> (adres içinde güvenli kodlanır). */
function profilePath(username) {
  return `${PROFILE_BASE}/${encodeURIComponent(username)}`;
}

/** Profil sayfaları kişiye özeldir: arama motorlarına kapalı, site haritasında yok. */
function profileSeo(username) {
  return {
    path: profilePath(username),
    title: `@${username} — WordBoost profili`,
    description: `@${username} kullanıcısının WordBoost profili: seri, rozetler ve kelime ilerlemesi.`,
    index: false,
  };
}

export function routeKey(view, sub) {
  if (view === "site-info" && sub && sub !== "features" && SITE_INFO_TABS.includes(sub)) return sub;
  if (view === "word-list" && sub && WORD_LEVELS.includes(sub)) return `words-${sub.toLowerCase()}`;
  return view;
}

export function seoForView(view, sub) {
  if (view === "word-of-the-day" && sub) return wotdRoute(sub) || SEO_ROUTES["word-of-the-day"];
  if ((view === "profile" || view === "public-profile") && sub) return profileSeo(sub);
  return SEO_ROUTES[routeKey(view, sub)] || DEFAULT_SEO;
}

/** Görünümün adresi; adresi olmayan görünümler (admin, başka kullanıcının profili) için null. */
export function pathForView(view, sub) {
  if (view === "word-of-the-day" && sub) {
    const r = wotdRoute(sub);
    if (r) return r.path;
  }
  if ((view === "profile" || view === "public-profile") && sub) return profilePath(sub);
  const route = SEO_ROUTES[routeKey(view, sub)];
  return route ? route.path : null;
}

/**
 * Adres → { view, siteInfoTab, wordLevel, known }. Bilinmeyen adres ana sayfaya düşer (known: false).
 * Aynı adresi paylaşan görünümlerde ilk tanımlanan kazanır (/room → room-menu).
 */
export function viewForPath(pathname) {
  let p = (pathname || "/").replace(/\/+$/, "") || "/";
  // Profil: kullanıcı adının harfleri korunur (küçültülmez)
  const prof = /^\/profile\/([^/]+)$/i.exec(p);
  if (prof) {
    try {
      const profileUsername = decodeURIComponent(prof[1]);
      if (profileUsername.trim()) return { view: "public-profile", siteInfoTab: null, wordLevel: null, profileUsername, known: true };
    } catch { /* bozuk kodlama: kendi profil sayfasına düşer */ }
    return { view: "profile", siteInfoTab: null, wordLevel: null, known: true };
  }
  p = p.toLowerCase();
  p = PATH_ALIASES[p] || p;
  if (p.startsWith(`${WOTD_BASE}/`)) {
    const r = wotdRoute(p.slice(WOTD_BASE.length + 1));
    if (r) return { view: "word-of-the-day", siteInfoTab: null, wordLevel: null, wotdSlug: r.wotdSlug, known: true };
    return { view: "word-of-the-day", siteInfoTab: null, wordLevel: null, known: false };
  }
  for (const [key, route] of Object.entries(SEO_ROUTES)) {
    if (route.path !== p) continue;
    if (SITE_INFO_TABS.includes(key)) return { view: "site-info", siteInfoTab: key, wordLevel: null, known: true };
    if (key === "site-info") return { view: "site-info", siteInfoTab: "features", wordLevel: null, known: true };
    if (route.wordLevel) return { view: "word-list", siteInfoTab: null, wordLevel: route.wordLevel, known: true };
    return { view: key, siteInfoTab: null, wordLevel: null, known: true };
  }
  return { view: "practice", siteInfoTab: null, wordLevel: null, known: false };
}

export function canonicalUrl(path) {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** Sitemap'e girecek benzersiz, herkese açık adresler (aynı path bir kez). */
export function sitemapEntries() {
  const seen = new Set();
  return Object.values(SEO_ROUTES).filter((r) => {
    if (r.index === false || seen.has(r.path)) return false;
    seen.add(r.path);
    return true;
  });
}

export function structuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: SITE_NAME,
        inLanguage: "tr-TR",
        description: DEFAULT_SEO.description,
      },
      {
        "@type": "WebApplication",
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        inLanguage: "tr-TR",
        description: DEFAULT_SEO.description,
        image: OG_IMAGE,
        offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" },
      },
    ],
  };
}
