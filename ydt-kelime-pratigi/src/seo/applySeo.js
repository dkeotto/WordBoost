import { canonicalUrl, seoForView } from "./routes.js";

function setMeta(selector, attr, value) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

/**
 * Uygulama içinde görünüm değiştiğinde başlık ve meta etiketlerini günceller
 * (Google JS'i çalıştırarak sayfayı okur; sekme başlığı da doğru görünür).
 */
export function applySeo(view) {
  if (typeof document === "undefined") return;
  const route = seoForView(view);
  const url = canonicalUrl(route.path);
  if (document.title !== route.title) document.title = route.title;
  setMeta('meta[name="description"]', "content", route.description);
  setMeta('link[rel="canonical"]', "href", url);
  setMeta('meta[property="og:url"]', "content", url);
  setMeta('meta[property="og:title"]', "content", route.title);
  setMeta('meta[property="og:description"]', "content", route.description);
  setMeta('meta[name="twitter:title"]', "content", route.title);
  setMeta('meta[name="twitter:description"]', "content", route.description);
}
