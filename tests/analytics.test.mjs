import { test } from "node:test";
import assert from "node:assert/strict";
import { safeAnalyticsPath, safeAnalyticsTitle, isSensitiveLocation, createAnalytics } from "../ydt-kelime-pratigi/src/utils/analytics.js";

test("adres yalnızca yol olarak gider; sorgu ve kullanıcı adı silinir", () => {
  assert.equal(safeAnalyticsPath("/test"), "/test");
  assert.equal(safeAnalyticsPath("/?token=abc&username=ali"), "/");
  assert.equal(safeAnalyticsPath("/kelimeler/ydt?q=hello#x"), "/kelimeler/ydt");
  assert.equal(safeAnalyticsPath("/profile/dkeotto"), "/profile/:kullanici");
  assert.equal(safeAnalyticsPath("/profile"), "/profile");
  assert.equal(safeAnalyticsPath("/auth/google/callback?code=1"), "/auth");
});

test("profil başlığı kullanıcı adı içermez", () => {
  assert.equal(safeAnalyticsTitle("/profile/dkeotto", "dkeotto — WordBoost"), "Profil — WordBoost");
  assert.equal(safeAnalyticsTitle("/test", "İngilizce Kelime Testi — WordBoost"), "İngilizce Kelime Testi — WordBoost");
});

test("hassas adresler: giriş anahtarı, profil sayfası, giriş dönüşü", () => {
  assert.equal(isSensitiveLocation({ pathname: "/", search: "?token=x&username=a" }), true);
  assert.equal(isSensitiveLocation({ pathname: "/", search: "?error=auth_cancel" }), true);
  assert.equal(isSensitiveLocation({ pathname: "/profile/ali.veli", search: "" }), true);
  assert.equal(isSensitiveLocation({ pathname: "/auth/google/callback", search: "" }), true);
  assert.equal(isSensitiveLocation({ pathname: "/profile", search: "" }), false);
  assert.equal(isSensitiveLocation({ pathname: "/test", search: "" }), false);
});

function fakeWindow(consent, pathname = "/") {
  const scripts = [];
  const timers = [];
  const w = {
    location: { origin: "https://wordboost.com.tr", hostname: "wordboost.com.tr", pathname, search: "" },
    dataLayer: undefined,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    document: {
      title: "WordBoost",
      cookie: "",
      getElementById: (id) => scripts.find((s) => s.id === id) || null,
      createElement: () => ({}),
      head: { appendChild: (s) => scripts.push(s) },
    },
    consent,
  };
  return { w, scripts, timers };
}
const calls = (w) => (w.dataLayer || []).map((a) => Array.from(a));
const manualViews = (w) => calls(w).filter((c) => c[0] === "event" && c[1] === "page_view").map((c) => c[2].page_path);
const make = (w) => createAnalytics({ win: w, measurementId: "G-TEST", getConsent: () => w.consent });

test("onay yokken veya reddedilmişken hiçbir şey yüklenmez ve gönderilmez", () => {
  for (const status of ["unknown", "rejected"]) {
    const { w, scripts } = fakeWindow(status, "/test");
    const a = make(w);
    a.init();
    a.pageView("/test");
    assert.equal(scripts.length, 0);
    assert.equal(calls(w).length, 0);
  }
});

test("onay verilince etiket bir kez yüklenir; Google sinyalleri ve reklam kişiselleştirme kapalı", () => {
  const { w, scripts } = fakeWindow("accepted", "/test");
  const a = make(w);
  a.init();
  a.init();
  assert.equal(scripts.length, 1);
  assert.match(scripts[0].src, /googletagmanager\.com\/gtag\/js\?id=G-TEST/);
  const config = calls(w).find((c) => c[0] === "config");
  assert.equal(config[1], "G-TEST");
  assert.equal(config[2].allow_google_signals, false);
  assert.equal(config[2].allow_ad_personalization_signals, false);
  assert.equal(config[2].page_location, "https://wordboost.com.tr/test");
  assert.equal(w["ga-disable-G-TEST"], false);
});

test("açılış sayfasını Google sayar; kod aynı sayfayı ikinci kez saymaz, sonraki sayfaları bir kez sayar", () => {
  const { w } = fakeWindow("accepted", "/test");
  const a = make(w);
  a.init();
  a.pageView("/test");
  a.pageView("/test");
  w.location.pathname = "/matching";
  a.pageView("/matching");
  a.pageView("/matching");
  w.location.pathname = "/test";
  a.pageView("/test");
  assert.deepEqual(manualViews(w), ["/matching", "/test"]);
  const v = calls(w).find((c) => c[0] === "event" && c[1] === "page_view");
  assert.equal(v[2].page_location, "https://wordboost.com.tr/matching");
});

test("profil sayfası temiz adresle sayılır, kullanıcı adı gönderilmez", () => {
  const { w } = fakeWindow("accepted", "/test");
  const a = make(w);
  a.init();
  w.location.pathname = "/profile/ali.veli";
  a.pageView("/profile/ali.veli");
  assert.deepEqual(manualViews(w), ["/profile/:kullanici"]);
  assert.ok(!JSON.stringify(calls(w)).includes("ali.veli"));
});

test("adreste giriş anahtarı varken etiket yüklenmez; adres temizlenince yüklenir", () => {
  const { w, scripts, timers } = fakeWindow("accepted", "/");
  w.location.search = "?token=eyJhbGciOi&username=ali";
  const a = make(w);
  a.init();
  a.pageView("/");
  assert.equal(scripts.length, 0);
  assert.equal(calls(w).length, 0);
  assert.equal(timers.length, 1, "temizlenince yeniden denemeli");
  w.location.search = "";
  timers.shift()();
  assert.equal(scripts.length, 1);
  assert.ok(!JSON.stringify(calls(w)).includes("eyJhbGciOi"));
});

test("profil sayfasında açılırsa etiket, kullanıcı başka sayfaya geçince yüklenir", () => {
  const { w, scripts } = fakeWindow("accepted", "/profile/ali.veli");
  const a = make(w);
  a.init();
  a.pageView("/profile/ali.veli");
  assert.equal(scripts.length, 0);
  w.location.pathname = "/test";
  a.pageView("/test");
  assert.equal(scripts.length, 1);
  assert.deepEqual(manualViews(w), [], "açılış sayfası Google'ın kendi sayımıyla sayılır");
  assert.ok(!JSON.stringify(calls(w)).includes("ali.veli"));
});

test("onay geri çekilince Google susturulur ve çerezler silinir; yeniden onayda açılır", () => {
  const { w } = fakeWindow("accepted", "/test");
  w.document.cookie = "_ga=GA1.1.1; _ga_TEST=GS1";
  const cookieWrites = [];
  let jar = w.document.cookie;
  Object.defineProperty(w.document, "cookie", { get: () => jar, set: (v) => { cookieWrites.push(v); } });
  const a = make(w);
  a.init();
  w.consent = "rejected";
  a.onConsentChange();
  assert.equal(w["ga-disable-G-TEST"], true);
  const update = calls(w).find((c) => c[0] === "consent" && c[1] === "update");
  assert.equal(update[2].analytics_storage, "denied");
  assert.ok(cookieWrites.some((c) => c.startsWith("_ga=;") && c.includes("Max-Age=0")));
  w.location.pathname = "/matching";
  a.pageView("/matching");
  assert.deepEqual(manualViews(w), []);
  w.consent = "accepted";
  a.onConsentChange();
  assert.equal(w["ga-disable-G-TEST"], false);
});

test("oturum ortasında onay verilince etiket yüklenir; açık sayfa Google tarafından bir kez sayılır", () => {
  const { w, scripts } = fakeWindow("unknown", "/kelimeler");
  const a = make(w);
  a.init();
  a.pageView("/kelimeler");
  assert.equal(scripts.length, 0);
  w.consent = "accepted";
  a.onConsentChange();
  assert.equal(scripts.length, 1);
  a.pageView("/kelimeler");
  assert.deepEqual(manualViews(w), []);
});
