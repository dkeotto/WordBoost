/**
 * Google Analytics 4 — yalnızca çerez bildiriminde "Kabul et" denirse yüklenir.
 *
 * Tarayıcıda doğrulanan Google etiketi davranışı (bu tasarımın nedeni):
 * - Etiket yüklenince bulunulan sayfayı kendisi sayar (send_page_view:false olsa bile)
 *   ve bunu tarayıcıdaki HAM adresle yapar.
 * - "Geliştirilmiş ölçüm"de "tarayıcı geçmişi olaylarına dayalı sayfa değişiklikleri"
 *   açıksa adres her değiştiğinde yine ham adresle sayım gönderir.
 * - Elle gönderilen olaylar ise gtag('set') ile verilen temiz adresi kullanır.
 *
 * Bu yüzden:
 * - Adres kişisel veri taşırken (giriş anahtarı ?token=, /profile/<kullanıcı adı>)
 *   etiket yüklenmez; kullanıcı başka bir sayfaya geçince yüklenir.
 * - Açılış sayfasını Google sayar; sonraki her sayfa değişimini kod, temiz adresle ve
 *   aynı adres için bir kez gönderir. Çift sayım olmaması için GA yönetiminde
 *   "tarayıcı geçmişi olaylarına dayalı sayfa değişiklikleri" kapatılmalıdır.
 * - Google sinyalleri ve reklam kişiselleştirme sinyalleri kapalı; kullanıcı kimliği gönderilmez.
 * - Onay geri çekilirse Google'ın resmî kapatma anahtarı (ga-disable-<kimlik>) açılır,
 *   analytics depolaması reddedilir ve _ga çerezleri silinir.
 */
import { getConsentStatus } from "./consentStorage.js";

export const GA_MEASUREMENT_ID =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_GA_MEASUREMENT_ID) || "G-VNJNNDY5P3";

const SCRIPT_ID = "wb-ga4";
const SENSITIVE_QUERY = /[?&](token|username|code|error)=/i;
const PROFILE_WITH_NAME = /^\/profile\/[^/]+/;
const RETRY_MS = 400;
const MAX_RETRIES = 75; // ~30 sn

/** Analytics'e giden yol: sorgu/hash yok, kullanıcı adı yok. */
export function safeAnalyticsPath(rawPath) {
  const path = String(rawPath || "/").split(/[?#]/)[0] || "/";
  if (PROFILE_WITH_NAME.test(path)) return "/profile/:kullanici";
  if (path.startsWith("/auth")) return "/auth";
  return path;
}

export function safeAnalyticsTitle(rawPath, title) {
  if (safeAnalyticsPath(rawPath) === "/profile/:kullanici") return "Profil — WordBoost";
  return String(title || "WordBoost");
}

/** Google etiketinin ham adresle sayım yapacağı için yüklenmemesi gereken adresler. */
export function isSensitiveLocation(loc) {
  const path = String(loc?.pathname || "/");
  return SENSITIVE_QUERY.test(String(loc?.search || "")) || PROFILE_WITH_NAME.test(path) || path.startsWith("/auth");
}

function clearGaCookies(doc, host) {
  if (!doc || typeof doc.cookie !== "string") return;
  const names = doc.cookie
    .split(";")
    .map((c) => c.split("=")[0].trim())
    .filter((n) => n === "_ga" || n.startsWith("_ga_") || n === "_gid");
  const bare = String(host || "").replace(/^www\./, "");
  const domains = ["", host, bare ? `.${bare}` : ""].filter((d, i, a) => a.indexOf(d) === i);
  for (const n of names) {
    for (const d of domains) {
      doc.cookie = `${n}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
    }
  }
}

export function createAnalytics({ win, measurementId = GA_MEASUREMENT_ID, getConsent = () => getConsentStatus().status }) {
  let started = false;
  let lastPath = null;
  let retries = 0;
  let retryPending = false;
  const disableKey = `ga-disable-${measurementId}`;

  const allowed = () => Boolean(measurementId) && getConsent() === "accepted";
  const locationFor = (path) => `${win.location?.origin || ""}${path}`;

  function gtag() {
    win.dataLayer = win.dataLayer || [];
    // gtag.js, dataLayer'a "arguments" nesnesinin kendisinin itilmesini bekler.
    win.dataLayer.push(arguments);
  }

  function setPage(rawPath) {
    const path = safeAnalyticsPath(rawPath);
    const page = { page_location: locationFor(path), page_title: safeAnalyticsTitle(rawPath, win.document?.title) };
    gtag("set", page);
    return { path, ...page };
  }

  function init() {
    if (started || !win || !allowed()) return;
    if (isSensitiveLocation(win.location)) {
      // Giriş anahtarı adresten kalkınca kendiliğinden yeniden dene; profil sayfasında
      // açıldıysa kullanıcı başka sayfaya geçtiğinde pageView yeniden dener.
      if (SENSITIVE_QUERY.test(String(win.location?.search || "")) && !retryPending && retries < MAX_RETRIES && typeof win.setTimeout === "function") {
        retryPending = true;
        retries += 1;
        win.setTimeout(() => {
          retryPending = false;
          init();
        }, RETRY_MS);
      }
      return;
    }
    started = true;
    win[disableKey] = false;
    win.gtag = win.gtag || gtag;
    gtag("consent", "default", { analytics_storage: "granted" });
    gtag("js", new Date());
    const page = setPage(win.location?.pathname);
    gtag("config", measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: page.page_location,
      page_title: page.page_title,
    });
    // Açılış sayfasını Google etiketi kendisi sayar; kod aynı sayfayı tekrar saymaz.
    lastPath = page.path;
    const doc = win.document;
    if (doc && !doc.getElementById(SCRIPT_ID)) {
      const s = doc.createElement("script");
      s.id = SCRIPT_ID;
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      doc.head.appendChild(s);
    }
  }

  function pageView(rawPath) {
    if (!allowed()) return;
    if (!started) {
      init();
      return;
    }
    const path = safeAnalyticsPath(rawPath);
    if (path === lastPath) return;
    lastPath = path;
    const page = setPage(rawPath);
    gtag("event", "page_view", { page_location: page.page_location, page_path: path, page_title: page.page_title });
  }

  function onConsentChange() {
    if (allowed()) {
      if (started) {
        win[disableKey] = false;
        gtag("consent", "update", { analytics_storage: "granted" });
        return;
      }
      init();
      return;
    }
    if (started) {
      gtag("consent", "update", { analytics_storage: "denied" });
      win[disableKey] = true;
    }
    lastPath = null;
    clearGaCookies(win.document, win.location?.hostname || "");
  }

  return { init, pageView, onConsentChange };
}

let shared = null;

/** Uygulama için tek örnek: onay değişimini dinler ve gerekiyorsa etiketi yükler. */
export function getAnalytics() {
  if (shared || typeof window === "undefined") return shared;
  shared = createAnalytics({ win: window });
  window.addEventListener("wb_consent_change", () => shared.onConsentChange());
  shared.init();
  return shared;
}
