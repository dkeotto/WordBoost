import { canonicalUrl, seoForView } from "./routes.js";

function setMeta(selector, attr, value) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

/**
 * Uygulama içinde görünüm değiştiğinde başlık ve meta etiketlerini günceller
 * (Google JS'i çalıştırarak sayfayı okur; sekme başlığı da doğru görünür).
 */
export function applySeo(view, siteInfoTab) {
  if (typeof document === "undefined") return;
  const route = seoForView(view, siteInfoTab);
  const url = canonicalUrl(route.path);
  if (document.title !== route.title) document.title = route.title;
  setMeta('meta[name="description"]', "content", route.description);
  setMeta('link[rel="canonical"]', "href", url);
  setMeta('meta[property="og:url"]', "content", url);
  setMeta('meta[property="og:title"]', "content", route.title);
  setMeta('meta[property="og:description"]', "content", route.description);
  setMeta('meta[name="twitter:title"]', "content", route.title);
  setMeta('meta[name="twitter:description"]', "content", route.description);
  setRobots(route.index === false ? "noindex, follow" : null);
}

/** Kişiye özel sayfalarda arama motorlarına "dizine ekleme" der; diğerlerinde etiketi kaldırır. */
function setRobots(value) {
  let el = document.head.querySelector('meta[name="robots"]');
  if (!value) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", "robots");
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}
