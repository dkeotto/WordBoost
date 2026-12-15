/**
 * Derleme sonrası SEO adımı (vite build'den sonra çalışır):
 *  - dist/index.html'e yapısal veri (JSON-LD) ekler
 *  - her herkese açık adres için dist/<yol>/index.html üretir (doğru başlık, açıklama,
 *    canonical ve paylaşım etiketleriyle; JS çalıştırmayan botlar ve sosyal önizlemeler için)
 *  - dist/robots.txt ve dist/sitemap.xml yazar
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SITE_URL,
  DEFAULT_SEO,
  SEO_ROUTES,
  canonicalUrl,
  sitemapEntries,
  structuredData,
} from "../src/seo/routes.js";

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

export function buildSitemap(today) {
  const urls = sitemapEntries()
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

function main() {
  if (!fs.existsSync(indexPath)) throw new Error(`[prerenderSeo] ${indexPath} yok; önce vite build çalışmalı.`);
  const base = addStructuredData(applyRouteHead(fs.readFileSync(indexPath, "utf8"), DEFAULT_SEO));
  fs.writeFileSync(indexPath, base);

  const written = [];
  for (const route of new Set(Object.values(SEO_ROUTES))) {
    if (route.path === "/" || route.index === false) continue;
    const dir = path.join(distDir, route.path.replace(/^\//, ""));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), applyRouteHead(base, route));
    written.push(route.path);
  }

  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(distDir, "sitemap.xml"), buildSitemap(today));
  fs.writeFileSync(path.join(distDir, "robots.txt"), buildRobots());
  console.log(`[prerenderSeo] ${written.length} sayfa + sitemap.xml + robots.txt yazıldı: ${written.join(", ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
