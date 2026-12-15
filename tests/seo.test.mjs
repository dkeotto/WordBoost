import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyRouteHead,
  addStructuredData,
  buildSitemap,
  buildRobots,
  escapeAttr,
} from '../ydt-kelime-pratigi/scripts/prerenderSeo.mjs';
import { SEO_ROUTES, DEFAULT_SEO, sitemapEntries, seoForView, pathForView, viewForPath } from '../ydt-kelime-pratigi/src/seo/routes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const indexHtml = fs.readFileSync(path.join(here, '..', 'ydt-kelime-pratigi', 'index.html'), 'utf8');

test('her sayfa için başlık, açıklama, canonical ve paylaşım etiketleri değişir', () => {
  const html = applyRouteHead(indexHtml, SEO_ROUTES.pricing);
  assert.match(html, /<title>Fiyatlandırma — WordBoost Premium, AI\+ ve Sınıf Planları<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/wordboost\.com\.tr\/pricing" \/>/);
  assert.match(html, /<meta property="og:url" content="https:\/\/wordboost\.com\.tr\/pricing" \/>/);
  assert.match(html, /<meta name="twitter:title" content="Fiyatlandırma/);
  assert.strictEqual((html.match(/<title>/g) || []).length, 1, 'tek title olmalı');
});

test('ana sayfa canonical sonunda / ile biter', () => {
  const html = applyRouteHead(indexHtml, DEFAULT_SEO);
  assert.match(html, /<link rel="canonical" href="https:\/\/wordboost\.com\.tr\/" \/>/);
});

test('tırnak ve < > HTML içinde kaçışlanır', () => {
  assert.strictEqual(escapeAttr('a "b" <c> & d'), 'a &quot;b&quot; &lt;c&gt; &amp; d');
  const html = applyRouteHead(indexHtml, { ...DEFAULT_SEO, title: 'x"><script>' });
  assert.ok(!html.includes('<title>x"><script>'), 'kaçışlanmamış başlık olmamalı');
});

test('yapısal veri bir kez eklenir', () => {
  const once = addStructuredData(indexHtml);
  const twice = addStructuredData(once);
  assert.strictEqual((twice.match(/application\/ld\+json/g) || []).length, 1);
  const json = once.match(/<script type="application\/ld\+json">(.*)<\/script>/)[1];
  assert.strictEqual(JSON.parse(json)['@graph'][0]['@type'], 'WebSite');
});

test('sitemap tüm herkese açık adresleri bir kez içerir', () => {
  const xml = buildSitemap('2026-01-01');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepStrictEqual(locs.sort(), sitemapEntries().map((r) => r.path === '/' ? 'https://wordboost.com.tr/' : `https://wordboost.com.tr${r.path}`).sort());
  assert.strictEqual(new Set(locs).size, locs.length);
  assert.ok(locs.includes('https://wordboost.com.tr/pricing'));
});

test('robots.txt sitemap gösterir ve API taranmaz', () => {
  const robots = buildRobots();
  assert.match(robots, /Sitemap: https:\/\/wordboost\.com\.tr\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/api\//);
});

test('bilinmeyen görünüm ana sayfa SEO bilgisini kullanır', () => {
  assert.strictEqual(seoForView('olmayan-gorunum'), DEFAULT_SEO);
  assert.strictEqual(seoForView('pricing').path, '/pricing');
});

test('açıklamalar Google sınırında (≤160 karakter), başlıklar ≤70', () => {
  for (const r of Object.values(SEO_ROUTES)) {
    assert.ok(r.description.length <= 160, `${r.path} açıklaması ${r.description.length} karakter`);
    assert.ok(r.title.length <= 70, `${r.path} başlığı ${r.title.length} karakter`);
  }
});

test('her bölümün kendi adresi var ve adres aynı bölümü açar', () => {
  const shared = { room: 'room-menu' }; // aynı adresi paylaşır; yenileyince oda menüsü açılır
  const tabs = ['about', 'privacy', 'terms'];
  for (const [view, route] of Object.entries(SEO_ROUTES)) {
    if (tabs.includes(view)) {
      assert.deepStrictEqual(viewForPath(route.path), { view: 'site-info', siteInfoTab: view, known: true });
      assert.strictEqual(pathForView('site-info', view), route.path);
      continue;
    }
    assert.strictEqual(pathForView(view), route.path, view);
    const back = viewForPath(route.path);
    assert.strictEqual(back.view, shared[view] || view, route.path);
    assert.strictEqual(back.known, true);
  }
  for (const p of ['/test', '/dashboard', '/leaderboard', '/phrasal-verbs', '/kelimeler']) {
    assert.ok(viewForPath(p).known, p);
  }
});

test('adres çözümleme: sondaki eğik çizgi, büyük harf, eski adresler ve bilinmeyenler', () => {
  assert.strictEqual(viewForPath('/leaderboard/').view, 'leaderboard');
  assert.strictEqual(viewForPath('/Dashboard').view, 'dashboard');
  assert.strictEqual(viewForPath('/info').view, 'site-info');
  assert.strictEqual(viewForPath('/resim').view, 'draw-reveal');
  assert.strictEqual(viewForPath('/bilgi').siteInfoTab, 'features');
  assert.deepStrictEqual(viewForPath('/yok-boyle-bir-sayfa'), { view: 'practice', siteInfoTab: null, known: false });
  assert.strictEqual(viewForPath('/').view, 'practice');
  assert.strictEqual(pathForView('admin'), null);
  assert.strictEqual(pathForView('public-profile'), null);
  assert.strictEqual(pathForView('site-info', 'features'), '/bilgi');
});

test('kişiye özel sayfalar site haritasına girmez', () => {
  const paths = sitemapEntries().map((r) => r.path);
  for (const p of ['/dashboard', '/favorites', '/wrong-words', '/profile', '/room']) assert.ok(!paths.includes(p), p);
  for (const p of ['/', '/test', '/kelimeler', '/synonyms', '/leaderboard', '/terms']) assert.ok(paths.includes(p), p);
});
