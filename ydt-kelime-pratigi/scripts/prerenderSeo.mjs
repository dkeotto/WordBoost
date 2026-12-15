/**
 * Derleme sonrası SEO adımı (vite build'den sonra çalışır):
 *  - dist/index.html'e yapısal veri (JSON-LD) ekler
 *  - her herkese açık adres için dist/<yol>/index.html üretir (doğru başlık, açıklama,
 *    canonical ve paylaşım etiketleriyle; JS çalıştırmayan botlar ve sosyal önizlemeler için)
 *  - kelime listesi sayfalarının (/kelimeler, /kelimeler/c1 …) içine kelimeleri düz HTML olarak yazar;
 *    React açılınca bu içerik uygulamayla değişir
 *  - dist/robots.txt ve dist/sitemap.xml yazar
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  SITE_URL,
  DEFAULT_SEO,
  SEO_ROUTES,
  WORD_LEVEL_ROUTES,
  canonicalUrl,
  sitemapEntries,
  wotdRoute,
  wotdSitemapEntries,
  structuredData,
} from "../src/seo/routes.js";

import { WOTD_ENTRIES, publishedEntries, istanbulDateKey, wotdSlug } from "../src/utils/wordOfTheDay.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(process.argv[2] || path.join(here, "..", "dist"));
const indexPath = path.join(distDir, "index.html");

export function escapeAttr(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function replaceOrFail(html, regex, replacement, label) {
  if (!regex.test(html)) throw new Error(`[prerenderSeo] index.html içinde bulunamadı: ${label}`);
  return html.replace(regex, replacement);
}

export function applyRouteHead(html, route) {
  const title = escapeAttr(route.title);
  const desc = escapeAttr(route.description);
  const url = escapeAttr(canonicalUrl(route.path));
  let out = html;
  out = replaceOrFail(out, /<title>[^<]*<\/title>/, `<title>${title}</title>`, "title");
  out = replaceOrFail(out, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${desc}" />`, "description");
  out = replaceOrFail(out, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`, "canonical");
  out = replaceOrFail(out, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${url}" />`, "og:url");
  out = replaceOrFail(out, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${title}" />`, "og:title");
  out = replaceOrFail(out, /<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${desc}" />`, "og:description");
  out = replaceOrFail(out, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${title}" />`, "twitter:title");
  out = replaceOrFail(out, /<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${desc}" />`, "twitter:description");
  return out;
}

export function addStructuredData(html) {
  if (html.includes('type="application/ld+json"')) return html;
  const json = JSON.stringify(structuredData()).replace(/</g, "\\u003c");
  return html.replace("</head>", `    <script type="application/ld+json">${json}</script>\n  </head>`);
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Seviye/kategori sayfaları arasında gezinme bağlantıları. */
function levelLinks(currentPath) {
  const all = [{ path: "/kelimeler", label: "Tümü" }].concat(
    Object.values(WORD_LEVEL_ROUTES).map((r) => ({ path: r.path, label: r.wordLevel }))
  );
  return all
    .map((l) =>
      l.path === currentPath
        ? `<strong>${escapeHtml(l.label)}</strong>`
        : `<a href="${l.path}">${escapeHtml(l.label)}</a>`
    )
    .join(" · ");
}

/**
 * Kelime sayfasının JS'siz içeriği. Seviye sayfalarında kelimeler alfabetik listelenir;
 * /kelimeler yalnızca seviye sayfalarına bağlantı verir (8.500 kelimeyi tek sayfaya basmamak için).
 */
export function wordListBody(route, words) {
  const style =
    "max-width:960px;margin:0 auto;padding:24px 16px;color:#eee;font-family:system-ui,sans-serif;line-height:1.5";
  const head = `<h1>${escapeHtml(route.heading || "YDT ve YDS Kelime Listesi")}</h1>`;
  const lead = `<p>${escapeHtml(route.lead || "Seviyeye göre İngilizce kelime listeleri, Türkçe anlamlarıyla.")}</p>`;
  const nav = `<nav aria-label="Seviyeler"><p>${levelLinks(route.path)}</p></nav>`;
  if (!route.wordLevel) return `<main style="${style}">${head}${lead}${nav}</main>`;
  const picked = words
    .filter((w) => (route.wordLevel === "YDT" ? w.ydt === true : w.level === route.wordLevel))
    .sort((a, b) => a.term.localeCompare(b.term, "en"));
  const items = picked
    .map((w) => `<li><strong>${escapeHtml(w.term)}</strong> (${escapeHtml(w.level)}) — ${escapeHtml(w.meaning)}</li>`)
    .join("");
  return `<main style="${style}">${head}${lead}<p>${picked.length} kelime.</p>${nav}<ul>${items}</ul></main>`;
}

const WOTD_STYLE =
  "max-width:820px;margin:0 auto;padding:24px 16px;color:#eceef1;font-family:system-ui,sans-serif;line-height:1.6";

/** Tek bir Günün Kelimesi sayfasının arama motorları için düz HTML içeriği. */
export function wotdBody(entry) {
  const e = escapeHtml;
  const ex = entry.ex.map(([en, tr]) => `<li><p>${e(en)}</p><p>${e(tr)}</p></li>`).join("");
  const fam = (entry.fam || []).map(([w, pos, tr]) => `<li><strong>${e(w)}</strong> (${e(pos)}): ${e(tr)}</li>`).join("");
  return (
    `<main style="${WOTD_STYLE}">` +
    `<p><a href="/gunun-kelimesi">Günün kelimesi</a></p>` +
    `<h1>${e(entry.term)}</h1>` +
    `<p>${e(entry.ipa)} · ${e(entry.pos)} · ${e(entry.level)}</p>` +
    `<p><strong>${e(entry.tr)}</strong></p><p>${e(entry.def)}</p>` +
    `<h2>Örnek cümleler</h2><ol>${ex}</ol>` +
    `<h2>Sık kullanılan kalıplar</h2><p>${entry.col.map(e).join(", ")}</p>` +
    `<h2>Eş ve zıt anlamlılar</h2><p>Eş anlamlı: ${entry.syn.map(e).join(", ")}</p>` +
    (entry.ant?.length ? `<p>Zıt anlamlı: ${entry.ant.map(e).join(", ")}</p>` : "") +
    (fam ? `<h2>Kelime ailesi</h2><ul>${fam}</ul>` : "") +
    `<h2>Akılda tutma ipucu</h2><p>${e(entry.tip)}</p>` +
    `<h2>YDT notu</h2><p>${e(entry.exam)}</p>` +
    `</main>`
  );
}

/** /gunun-kelimesi için: bugüne kadar yayımlanan kelimelerin bağlantıları. */
export function wotdIndexBody(todayKey) {
  const links = publishedEntries(todayKey)
    .slice()
    .sort((a, b) => a.term.localeCompare(b.term, "en"))
    .map((w) => `<li><a href="/gunun-kelimesi/${wotdSlug(w.term)}">${escapeHtml(w.term)}</a> — ${escapeHtml(w.tr)}</li>`)
    .join("");
  return (
    `<main style="${WOTD_STYLE}"><h1>Günün Kelimesi</h1>` +
    `<p>Her gün YDT ve YDS için seçilmiş bir İngilizce kelime: anlamı, örnek cümleler, kalıplar, ipucu ve mini soru.</p>` +
    `<ul>${links}</ul></main>`
  );
}

export function injectBody(html, body) {
  const marker = '<div id="root"></div>';
  if (!html.includes(marker)) throw new Error("[prerenderSeo] index.html içinde <div id=\"root\"></div> yok");
  return html.replace(marker, `<div id="root">${body}</div>`);
}

/** Kelime verisi: önce depodaki data/words.js, yoksa canlı API; ikisi de yoksa boş (sayfalar yine çalışır). */
async function loadWords() {
  const file = path.resolve(here, "..", "..", "data", "words.js");
  if (fs.existsSync(file)) {
    const words = createRequire(import.meta.url)(file);
    if (Array.isArray(words) && words.length) return { words, source: "data/words.js" };
  }
  try {
    const res = await fetch(`${SITE_URL}/api/words`, { signal: AbortSignal.timeout(30000) });
    const words = await res.json();
    if (Array.isArray(words) && words.length) return { words, source: "canlı API" };
  } catch (err) {
    console.warn(`[prerenderSeo] kelimeler API'den alınamadı: ${err.message}`);
  }
  return { words: [], source: "yok" };
}

export function buildSitemap(today) {
  const urls = [...sitemapEntries(), ...wotdSitemapEntries(today)]
    .map(
      (r) =>
        `  <url>\n    <loc>${canonicalUrl(r.path)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function buildRobots() {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
}

async function main() {
  if (!fs.existsSync(indexPath)) throw new Error(`[prerenderSeo] ${indexPath} yok; önce vite build çalışmalı.`);
  const base = addStructuredData(applyRouteHead(fs.readFileSync(indexPath, "utf8"), DEFAULT_SEO));
  fs.writeFileSync(indexPath, base);

  const { words, source } = await loadWords();
  console.log(`[prerenderSeo] kelime kaynağı: ${source} (${words.length})`);

  const written = [];
  for (const route of new Set(Object.values(SEO_ROUTES))) {
    if (route.path === "/" || route.index === false) continue;
    const dir = path.join(distDir, route.path.replace(/^\//, ""));
    fs.mkdirSync(dir, { recursive: true });
    let html = applyRouteHead(base, route);
    const isWordPage = route.wordLevel || route === SEO_ROUTES["word-list"];
    if (isWordPage && (words.length || !route.wordLevel)) html = injectBody(html, wordListBody(route, words));
    if (route === SEO_ROUTES["word-of-the-day"]) html = injectBody(html, wotdIndexBody(istanbulDateKey()));
    fs.writeFileSync(path.join(dir, "index.html"), html);
    written.push(route.path);
  }

  // Günün Kelimesi: her kelimenin kendi sayfası (site haritasına yalnızca yayımlananlar girer)
  for (const entry of WOTD_ENTRIES) {
    const route = wotdRoute(entry.term);
    const dir = path.join(distDir, route.path.replace(/^\//, ""));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), injectBody(applyRouteHead(base, route), wotdBody(entry)));
  }
  written.push(`${WOTD_ENTRIES.length} günün kelimesi sayfası`);

  const today = istanbulDateKey();
  fs.writeFileSync(path.join(distDir, "sitemap.xml"), buildSitemap(today));
  fs.writeFileSync(path.join(distDir, "robots.txt"), buildRobots());
  console.log(`[prerenderSeo] ${written.length} sayfa + sitemap.xml + robots.txt yazıldı: ${written.join(", ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
