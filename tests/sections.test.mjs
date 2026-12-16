import { test } from "node:test";
import assert from "node:assert/strict";
import { favKey, isFavorite, toggleFavoriteIn } from "../ydt-kelime-pratigi/src/utils/favorites.js";
import { testPool, testSummary, shuffle } from "../ydt-kelime-pratigi/src/utils/testSession.js";

const empty = { words: [], synonyms: [], phrasal: [] };
const abate = { term: "abate", meaning: "azalmak", level: "C1", ydt: true };

test("favKey: kelime nesnesi terimiyle, eş anlamlı anahtarı kendisiyle", () => {
  assert.equal(favKey(abate), "abate");
  assert.equal(favKey("big__large__A1"), "big__large__A1");
  assert.equal(favKey(null), null);
  assert.equal(favKey({}), null);
});

test("toggleFavoriteIn: kelime ekler ve aynı kelimeyi tekrar verince çıkarır", () => {
  const added = toggleFavoriteIn(empty, "words", abate);
  assert.deepEqual(added.words, [abate]);
  assert.equal(isFavorite(added.words, abate), true);
  const removed = toggleFavoriteIn(added, "words", { term: "abate" });
  assert.deepEqual(removed.words, []);
  assert.equal(empty.words.length, 0, "girdi değiştirilmemeli");
});

test("toggleFavoriteIn: eş anlamlı ve phrasal anahtarları metin olarak saklanır", () => {
  const a = toggleFavoriteIn(empty, "synonyms", "big__large__A1");
  assert.deepEqual(a.synonyms, ["big__large__A1"]);
  assert.equal(isFavorite(a.synonyms, "big__large__A1"), true);
  const b = toggleFavoriteIn(a, "synonyms", "big__large__A1");
  assert.deepEqual(b.synonyms, []);
});

test("toggleFavoriteIn: geçersiz öğe ve eksik liste güvenle ele alınır", () => {
  assert.equal(toggleFavoriteIn(empty, "words", undefined), empty);
  const r = toggleFavoriteIn({}, "phrasal", "give__up__B1");
  assert.deepEqual(r.phrasal, ["give__up__B1"]);
});

const words = [
  { term: "a1word", level: "A1" },
  { term: "b2word", level: "B2", ydt: true },
  { term: "c1word", level: "C1", ydt: true },
  { term: "b1word", level: "B1" },
];

test("testPool: kaynağa göre kelimeleri seçer", () => {
  assert.equal(testPool(words, [], "all").length, 4);
  assert.deepEqual(testPool(words, [], "ydt").map((w) => w.term), ["b2word", "c1word"]);
  assert.deepEqual(testPool(words, [], "B").map((w) => w.term), ["b2word", "b1word"]);
  assert.deepEqual(testPool(words, [], "C").map((w) => w.term), ["c1word"]);
  assert.deepEqual(testPool(words, [{ term: "x" }], "wrong").map((w) => w.term), ["x"]);
});

test("testSummary: doğru, yanlış, yüzde ve en uzun seriyi hesaplar", () => {
  const r = [true, true, false, true, true, true, false].map((correct) => ({ correct }));
  assert.deepEqual(testSummary(r), { total: 7, correct: 5, wrong: 2, percent: 71, bestStreak: 3 });
  assert.deepEqual(testSummary([]), { total: 0, correct: 0, wrong: 0, percent: 0, bestStreak: 0 });
});

test("shuffle: aynı öğeleri yeni dizide döndürür", () => {
  const src = [1, 2, 3, 4, 5];
  const out = shuffle(src, () => 0.3);
  assert.notEqual(out, src);
  assert.deepEqual([...out].sort(), src);
});
