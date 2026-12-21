import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { isUsableWordList, readWordsCache, retryDelayMs } from "../ydt-kelime-pratigi/src/utils/wordsLoading.js";

const require = createRequire(import.meta.url);
const { createWordsHandler } = require("../src/routes/words.js");

function fakeRes() {
  return {
    statusCode: 200, headers: {}, body: undefined,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("veritabanı bağlı değilken boş liste yerine 503 döner", async () => {
  let queried = false;
  const h = createWordsHandler({ getReadyState: () => 2, findWords: async () => { queried = true; return []; } });
  const res = fakeRes();
  await h({}, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "db_unavailable");
  assert.equal(res.headers["retry-after"], "5");
  assert.equal(queried, false);
});

test("veritabanı boş liste verirse 503 döner", async () => {
  const h = createWordsHandler({ getReadyState: () => 1, findWords: async () => [] });
  const res = fakeRes();
  await h({}, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "words_empty");
});

test("kelimeler varsa liste aynen döner", async () => {
  const words = [{ term: "a" }, { term: "b" }];
  const h = createWordsHandler({ getReadyState: () => 1, findWords: async () => words });
  const res = fakeRes();
  await h({}, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, words);
});

test("boş veya bozuk liste kullanılabilir sayılmaz", () => {
  assert.equal(isUsableWordList([]), false);
  assert.equal(isUsableWordList({ error: "x" }), false);
  assert.equal(isUsableWordList(null), false);
  assert.equal(isUsableWordList([{ term: "a" }]), true);
});

test("önbellekteki boş liste yok sayılır, eskimiş liste yalnız istenirse kullanılır", () => {
  const now = 1_000_000_000;
  const fresh = JSON.stringify({ ts: now - 1000, words: [{ term: "a" }] });
  const stale = JSON.stringify({ ts: now - 13 * 3600_000, words: [{ term: "a" }] });
  const empty = JSON.stringify({ ts: now - 1000, words: [] });
  assert.deepEqual(readWordsCache(fresh, now), [{ term: "a" }]);
  assert.equal(readWordsCache(empty, now), null);
  assert.equal(readWordsCache(stale, now), null);
  assert.deepEqual(readWordsCache(stale, now, { allowStale: true }), [{ term: "a" }]);
  assert.equal(readWordsCache("bozuk{", now), null);
});

test("yeniden deneme aralığı artar ve 30 saniyede durur", () => {
  assert.equal(retryDelayMs(0), 2000);
  assert.equal(retryDelayMs(1), 4000);
  assert.equal(retryDelayMs(2), 8000);
  assert.equal(retryDelayMs(10), 30000);
});
