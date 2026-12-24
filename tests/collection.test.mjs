import test from "node:test";
import assert from "node:assert/strict";
import server from "../src/lib/collection.js";
import { PAINTINGS as SERVER_PAINTINGS } from "../src/constants/paintings.js";
import { BADGES as SERVER_BADGES } from "../src/constants/badges.js";
import { memoryUser } from "./fixtures/memoryUser.js";
import catalog from "../src/lib/paintingCatalog.js";
import { PAINTINGS, RARITIES, applyPaintingEdits, paintingUrl } from "../ydt-kelime-pratigi/src/constants/paintings.js";
import { BADGES } from "../ydt-kelime-pratigi/src/constants/badges.js";
import { DIFFICULTIES, tileCount, nextOpenTiles, buildQuestion, collectionSummary, collectorTitle } from "../ydt-kelime-pratigi/src/utils/puzzleRules.js";
import { LEARNING_TIPS } from "../ydt-kelime-pratigi/src/data/learningTips.js";

const T0 = new Date("2026-03-10T10:00:00Z");
const later = (s) => new Date(T0.getTime() + s * 1000);

test("ön yüz ve sunucu aynı tabloları, oranları ve rozetleri kullanır", () => {
  assert.deepEqual(Object.fromEntries(PAINTINGS.map((p) => [p.id, p.rarity])), SERVER_PAINTINGS);
  assert.deepEqual(Object.values(BADGES), Object.values(SERVER_BADGES));
  for (const [id, d] of Object.entries(DIFFICULTIES)) {
    assert.deepEqual([tileCount(id), d.odds], [server.DIFFICULTIES[id].tiles, server.DIFFICULTIES[id].odds]);
    assert.equal(Object.values(d.odds).reduce((a, b) => a + b), 100);
  }
});

test("her tablonun değeri farklı nadirliklerde artar ve görsel adresi geçerlidir", () => {
  const values = (r) => PAINTINGS.filter((p) => p.rarity === r).map((p) => p.value);
  const order = Object.keys(RARITIES);
  for (let i = 1; i < order.length; i += 1) assert.ok(Math.min(...values(order[i])) > Math.max(...values(order[i - 1])));
  for (const p of PAINTINGS) assert.match(paintingUrl(p, 500), /^https:\/\/thumb\.wikimedia\.org\/.+\/500px-[^/]+\.jpg$/);
});

test("yanlış cevap kolay ve ortada 1, zorda 3 kare kapatır; sıfırın altına inmez", () => {
  assert.deepEqual(Object.keys(DIFFICULTIES).map(tileCount), [9, 16, 25]);
  assert.deepEqual(["easy", "medium", "hard"].map((d) => nextOpenTiles(5, false, d)), [4, 4, 2]);
  assert.equal(nextOpenTiles(2, false, "hard"), 0);
  assert.equal(nextOpenTiles(24, true, "hard"), 25);
});

test("soruda dört farklı anlam olur, sorulan kelime tekrar gelmez", () => {
  const words = "abcdefgh".split("").map((term, i) => ({ term, meaning: i < 2 ? "aynı" : `m${i}` }));
  const asked = new Set();
  for (let i = 0; i < words.length; i += 1) {
    const { word, options } = buildQuestion(words, asked);
    assert.ok(!asked.has(word.term));
    asked.add(word.term);
    assert.equal(new Set(options.map((o) => o.meaning)).size, 4);
    assert.ok(options.includes(word));
  }
});

test("zorluk arttıkça efsane şansı artar; önce eksik tablolar gelir", () => {
  const rolls = (...v) => () => v.shift() ?? 0;
  assert.equal(SERVER_PAINTINGS[server.pickPainting("easy", {}, rolls(0.98, 0))], "ultra");
  assert.equal(SERVER_PAINTINGS[server.pickPainting("hard", {}, rolls(0.9, 0))], "legendary");
  const owned = { "mona-lisa": { n: 1 }, "starry-night": { n: 1 }, "pearl-earring": { n: 1 } };
  assert.equal(server.pickPainting("hard", owned, rolls(0.9, 0.99)), "the-scream");
});

test("kart yalnızca başlatılan bulmaca bitince ve bir kez verilir", async () => {
  const User = memoryUser({ _id: "u", badges: ["newbie"] });
  const user = () => structuredClone(User.doc);
  assert.equal(await server.finishPuzzle(User, user(), "easy", T0), null);
  const painting = await server.startPuzzle(User, user(), "easy", T0);
  assert.equal(await server.startPuzzle(User, user(), "easy", T0), painting, "yarım kalan bulmaca aynı tabloyla sürer");
  assert.equal(await server.finishPuzzle(User, user(), "easy", later(5)), null, "çok hızlı");
  assert.equal(await server.finishPuzzle(User, user(), "hard", later(60)), null, "başka zorluk");
  const snapshot = user();
  const won = await server.finishPuzzle(User, snapshot, "easy", later(20));
  assert.deepEqual([won.painting, won.copies, won.newBadges.map((b) => b.id)], [painting, 1, ["painter"]]);
  assert.equal(await server.finishPuzzle(User, snapshot, "easy", later(21)), null, "aynı bulmaca ikinci kez");
  assert.deepEqual(User.doc.badges, ["newbie", "painter"]);
});

test("koleksiyoner unvanları kart sayısıyla yükselir", () => {
  const ids = (n, owned) => server.collectionBadges(n, owned).map((b) => b.id);
  assert.deepEqual(ids(2, ["painter"]), []);
  assert.deepEqual(ids(10, ["painter", "collector_3"]), ["collector_10"]);
  assert.equal(ids(30, []).length, 5);
  assert.equal(collectorTitle(["collector_3", "collector_10"]), "Kıdemli Koleksiyoner");
  const s = collectionSummary({ "mona-lisa": { n: 2 }, "flaming-june": { n: 1 }, uydurma: { n: 1 } });
  assert.deepEqual([s.count, s.total, s.value, s.title, s.next.need], [2, 30, 260, null, 3]);
});

test("yönetici değişikliği: gizlenen tablo çıkmaz ama kazanılmış kart görünür, eklenen tablo çıkar", () => {
  const edits = [
    ...["starry-night", "pearl-earring", "the-scream"].map((id) => ({ id, hidden: true })),
    { id: "tablo-1", title: "Yeni", artist: "Ressam", year: 2000, rarity: "legendary", value: 300, imageVersion: 5 },
  ];
  const open = catalog.openPaintings(edits);
  assert.deepEqual(Object.keys(open).filter((id) => open[id] === "legendary"), ["mona-lisa", "tablo-1"]);
  const rolls = [0.99, 0.99];
  assert.equal(server.pickPainting("hard", { "mona-lisa": { n: 1 } }, () => rolls.shift(), open), "tablo-1");
  assert.equal(server.pickPainting("hard", {}, () => 0.99, { "hay-wain": "common" }), "hay-wain", "nadirlikte tablo kalmadıysa başkası");
  const s = collectionSummary({ "the-scream": { n: 1 } }, applyPaintingEdits(edits));
  assert.deepEqual([s.total, s.count, s.value, s.shown[0].id], [29, 1, 200, "tablo-1"]);
});

test("tablo formu ve görseli doğrulanır", () => {
  const ok = { title: " Ad ", artist: "R", year: "1900", rarity: "rare", value: "50", x: 10, y: "90", hidden: false, id: "x", image: "y" };
  assert.deepEqual(catalog.cleanPainting(ok).value, { title: "Ad", artist: "R", year: 1900, rarity: "rare", value: 50, x: 10, y: 90, hidden: false });
  for (const bad of [{ title: " " }, { year: "" }, { rarity: "toString" }, { value: 0 }, { value: 1.5 }, { x: 101 }]) {
    assert.ok(catalog.cleanPainting({ ...ok, ...bad }).error, JSON.stringify(bad));
  }
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200)]);
  assert.ok(catalog.decodeJpeg(jpeg.toString("base64")));
  assert.equal(catalog.decodeJpeg(Buffer.from("<svg onload=x>".repeat(20)).toString("base64")), null);
  assert.equal(catalog.decodeJpeg({ $gt: "" }), null);
  assert.equal(catalog.isPaintingId("a.b"), false);
});

test("YDT süresi 120 dakikadır", () => {
  const tip = LEARNING_TIPS.find((t) => t.body.includes("80 soru"));
  assert.match(tip.body, /120 dakika/);
});
