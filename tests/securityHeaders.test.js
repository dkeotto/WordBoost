const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { securityHeaders } = require("../src/middleware/securityHeaders");

function run(url) {
  const headers = {};
  const res = { setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, removeHeader: (k) => { delete headers[k.toLowerCase()]; } };
  let nextCalled = false;
  securityHeaders({ url, path: url.split("?")[0] }, res, () => { nextCalled = true; });
  return { headers, nextCalled };
}

test("API yanıtları temel güvenlik başlıklarını taşır", () => {
  const { headers, nextCalled } = run("/api/words");
  assert.equal(nextCalled, true);
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["referrer-policy"], "no-referrer");
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["content-security-policy"], "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  assert.equal(headers["cross-origin-resource-policy"], "cross-origin");
});

test("API dışındaki yollara sıkı CSP konmaz (site başka yerden sunulursa bozulmasın)", () => {
  const { headers } = run("/kelimeler");
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["content-security-policy"], undefined);
});

test("uygulama 'X-Powered-By: Express' göndermez", async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-headers";
  const { createApp } = require("../src/app");
  const app = createApp();
  const server = http.createServer(app).listen(0);
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address();
  const res = await fetch(`http://127.0.0.1:${port}/api/health`);
  server.close();
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("site sayfaları (Vercel) güvenlik başlıklarını taşır, reklam ve mikrofon bozulmaz", () => {
  const cfg = require("../ydt-kelime-pratigi/vercel.json");
  const rule = (cfg.headers || []).find((h) => h.source === "/((?!api/).*)");
  assert.ok(rule, "sayfalar için başlık kuralı yok");
  const h = Object.fromEntries(rule.headers.map((x) => [x.key.toLowerCase(), x.value]));
  assert.equal(h["x-content-type-options"], "nosniff");
  assert.equal(h["referrer-policy"], "strict-origin-when-cross-origin");
  assert.equal(h["x-frame-options"], "SAMEORIGIN");
  assert.match(h["content-security-policy"], /frame-ancestors 'self'/);
  assert.match(h["content-security-policy"], /object-src 'none'/);
  assert.match(h["content-security-policy"], /base-uri 'self'/);
  // Betik kaynağı kısıtlanmaz: AdSense/Analytics çok sayıda Google alanından yüklenir.
  assert.doesNotMatch(h["content-security-policy"], /script-src|default-src/);
  // Konuşma pratiği mikrofonu kullanır; kamera ve konum kullanılmaz.
  assert.match(h["permissions-policy"], /microphone=\(self\)/);
  assert.match(h["permissions-policy"], /camera=\(\)/);
  assert.match(h["permissions-policy"], /geolocation=\(\)/);
  // Google reklam API'leri kapatılmaz.
  assert.doesNotMatch(h["permissions-policy"], /browsing-topics|attribution-reporting|run-ad-auction|join-ad-interest-group/);
});
