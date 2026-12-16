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
  wordListBody,
  injectBody,
} from '../ydt-kelime-pratigi/scripts/prerenderSeo.mjs';
import { SEO_ROUTES, DEFAULT_SEO, sitemapEntries, seoForView, pathForView, viewForPath, WORD_LEVELS } from '../ydt-kelime-pratigi/src/seo/routes.js';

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
    if (route.wordLevel) continue; // seviye sayfaları ayrı testte
    if (tabs.includes(view)) {
      assert.deepStrictEqual(viewForPath(route.path), { view: 'site-info', siteInfoTab: view, wordLevel: null, known: true });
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
  assert.deepStrictEqual(viewForPath('/yok-boyle-bir-sayfa'), { view: 'practice', siteInfoTab: null, wordLevel: null, known: false });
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

test('kelime listesinin seviye sayfaları adres ↔ seviye olarak eşleşir', () => {
  for (const lvl of WORD_LEVELS) {
    const p = `/kelimeler/${lvl.toLowerCase()}`;
    assert.strictEqual(pathForView('word-list', lvl), p);
    assert.deepStrictEqual(viewForPath(p), { view: 'word-list', siteInfoTab: null, wordLevel: lvl, known: true });
    assert.strictEqual(seoForView('word-list', lvl).path, p);
    assert.ok(sitemapEntries().some((r) => r.path === p), p);
  }
  assert.strictEqual(pathForView('word-list', 'ALL'), '/kelimeler');
  assert.strictEqual(viewForPath('/kelimeler/C1/').wordLevel, 'C1');
  assert.strictEqual(viewForPath('/kelimeler').wordLevel, null);
});

test('seviye sayfasının JS\'siz içeriği yalnızca o seviyenin kelimelerini alfabetik ve güvenli yazar', () => {
  const words = [
    { term: 'zeal', meaning: 'şevk', level: 'C1', ydt: true },
    { term: 'abide', meaning: '<b>uymak</b> & katlanmak', level: 'C1', ydt: false },
    { term: 'cat', meaning: 'kedi', level: 'A1', ydt: false },
  ];
  const c1 = wordListBody(SEO_ROUTES['words-c1'], words);
  assert.ok(c1.indexOf('abide') < c1.indexOf('zeal'));
  assert.ok(!c1.includes('>cat<'));
  assert.ok(c1.includes('&lt;b&gt;uymak&lt;/b&gt; &amp; katlanmak'));
  assert.ok(c1.includes('<p>2 kelime.</p>'));
  assert.ok(c1.includes('<a href="/kelimeler/a1">A1</a>') && c1.includes('<strong>C1</strong>'));
  const ydt = wordListBody(SEO_ROUTES['words-ydt'], words);
  assert.ok(ydt.includes('zeal') && !ydt.includes('abide'));
  const all = wordListBody(SEO_ROUTES['word-list'], words);
  assert.ok(!all.includes('<li>') && all.includes('href="/kelimeler/c2"'));
  const html = injectBody(indexHtml, c1);
  assert.ok(html.includes('<div id="root"><main'));
});

test('Günün Kelimesi: bugünün sayfası ve her kelimenin kendi adresi', async () => {
  const { wotdRoute, wotdSitemapEntries } = await import('../ydt-kelime-pratigi/src/seo/routes.js');
  assert.strictEqual(pathForView('word-of-the-day'), '/gunun-kelimesi');
  assert.strictEqual(pathForView('word-of-the-day', 'mitigate'), '/gunun-kelimesi/mitigate');
  assert.deepStrictEqual(viewForPath('/gunun-kelimesi'), { view: 'word-of-the-day', siteInfoTab: null, wordLevel: null, known: true });
  assert.deepStrictEqual(viewForPath('/Gunun-Kelimesi/Mitigate/'), { view: 'word-of-the-day', siteInfoTab: null, wordLevel: null, wotdSlug: 'mitigate', known: true });
  // Bilinmeyen kelime: bugünün sayfasına düşer
  assert.deepStrictEqual(viewForPath('/gunun-kelimesi/yok'), { view: 'word-of-the-day', siteInfoTab: null, wordLevel: null, known: false });
  const r = seoForView('word-of-the-day', 'mitigate');
  assert.match(r.title, /^mitigate ne demek\?/);
  assert.match(r.description, /hafifletmek/);
  assert.strictEqual(wotdRoute('yok'), null);
  // Site haritası yalnızca yayımlanmış günleri içerir
  assert.deepStrictEqual(wotdSitemapEntries('2026-12-17').map((e) => e.path), ['/gunun-kelimesi/mitigate', '/gunun-kelimesi/abundant']);
  assert.strictEqual(wotdSitemapEntries('2026-12-10').length, 0);
  assert.ok(sitemapEntries().some((e) => e.path === '/gunun-kelimesi'));
});

test('Günün Kelimesi sayfaları önceden üretilir ve site haritasına yayımlananlar girer', async () => {
  const { wotdBody, wotdIndexBody } = await import('../ydt-kelime-pratigi/scripts/prerenderSeo.mjs');
  const { entryBySlug } = await import('../ydt-kelime-pratigi/src/utils/wordOfTheDay.js');
  const body = wotdBody(entryBySlug('mitigate'));
  assert.match(body, /<h1>mitigate<\/h1>/);
  assert.match(body, /hafifletmek, etkisini azaltmak/);
  assert.match(body, /The new flood barriers helped mitigate/);
  assert.match(body, /href="\/gunun-kelimesi"/);
  const idx = wotdIndexBody('2026-12-17');
  assert.match(idx, /href="\/gunun-kelimesi\/abundant"/);
  assert.doesNotMatch(idx, /href="\/gunun-kelimesi\/accumulate"/);
  const xml = buildSitemap('2026-12-17');
  assert.match(xml, /<loc>https:\/\/wordboost\.com\.tr\/gunun-kelimesi<\/loc>/);
  assert.match(xml, /<loc>https:\/\/wordboost\.com\.tr\/gunun-kelimesi\/abundant<\/loc>/);
  assert.doesNotMatch(xml, /gunun-kelimesi\/accumulate/);
});

test('profil adresleri: /profile/<kullanıcı adı>', () => {
  assert.deepStrictEqual(viewForPath('/profile/dkeotto'), {
    view: 'public-profile', siteInfoTab: null, wordLevel: null, profileUsername: 'dkeotto', known: true,
  });
  // Kullanıcı adının büyük/küçük harfi ve özel karakterleri korunur
  assert.strictEqual(viewForPath('/profile/DkeOtto/').profileUsername, 'DkeOtto');
  assert.strictEqual(viewForPath('/profile/ali%C5%9F').profileUsername, 'aliş');
  assert.strictEqual(viewForPath('/profile/%E0%A4').view, 'profile'); // bozuk adres çökmez
  assert.strictEqual(viewForPath('/profile').view, 'profile');
  assert.strictEqual(viewForPath('/Profile/').view, 'profile');

  assert.strictEqual(pathForView('profile'), '/profile');
  assert.strictEqual(pathForView('profile', 'dkeotto'), '/profile/dkeotto');
  assert.strictEqual(pathForView('public-profile', 'dkeotto'), '/profile/dkeotto');
  assert.strictEqual(pathForView('public-profile', 'a b/c'), '/profile/a%20b%2Fc');
  assert.strictEqual(viewForPath(pathForView('public-profile', 'a b/c')).profileUsername, 'a b/c');

  const seo = seoForView('public-profile', 'dkeotto');
  assert.strictEqual(seo.path, '/profile/dkeotto');
  assert.match(seo.title, /@dkeotto/);
  assert.strictEqual(seo.index, false);
  assert.strictEqual(seoForView('profile', 'dkeotto').index, false);
  assert.ok(!sitemapEntries().some((r) => r.path.startsWith('/profile')));
});
