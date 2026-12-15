/**
 * SEO için tek kaynak: herkese açık adresler, başlıklar ve açıklamalar.
 * Hem tarayıcıda (applySeo) hem derleme sonrası betikte (scripts/prerenderSeo.mjs)
 * kullanılır; bu yüzden burada tarayıcı API'si kullanılmaz.
 */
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

/** Uygulamadaki görünüm adı (currentView) → SEO bilgisi. */
export const SEO_ROUTES = {
  practice: DEFAULT_SEO,
  pricing: {
    path: "/pricing",
    title: "Fiyatlandırma — WordBoost Premium, AI+ ve Sınıf Planları",
    description:
      "WordBoost planlarını karşılaştırın: reklamsız Premium, yapay zekâ destekli AI+ ve öğretmenler için sınıf lisansı.",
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
  classroom: {
    path: "/classroom",
    title: "Öğretmenler için Sınıf — WordBoost",
    description:
      "Öğrencilerinizi sınıfa davet edin, kelime ödevleri verin ve her öğrencinin ilerlemesini tek panelden takip edin.",
    changefreq: "monthly",
    priority: "0.7",
  },
  "draw-reveal": {
    path: "/draw",
    title: "Çiz ve Bul — İngilizce Kelime Oyunu | WordBoost",
    description:
      "Arkadaşlarınızla çizerek İngilizce kelime tahmin edin: eğlenceli, çok oyunculu kelime oyunu.",
    changefreq: "monthly",
    priority: "0.6",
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

export function seoForView(view) {
  return SEO_ROUTES[view] || DEFAULT_SEO;
}

export function canonicalUrl(path) {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** Sitemap'e girecek benzersiz adresler (aynı path bir kez). */
export function sitemapEntries() {
  const seen = new Set();
  return Object.values(SEO_ROUTES).filter((r) => {
    if (seen.has(r.path)) return false;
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
