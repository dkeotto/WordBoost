const test = require("node:test");
const assert = require("node:assert/strict");
const {
  todayKey,
  applyDailyAiUsage,
  isFreeAiAllowed,
} = require("../src/lib/aiUsage");

test("todayKey ISO tarih döndürür", () => {
  assert.equal(todayKey(new Date("2026-03-05T13:30:00Z")), "2026-03-05");
});

test("applyDailyAiUsage sayacı artırır", () => {
  const user = {};
  const now = new Date("2026-03-05T10:00:00Z");
  assert.equal(applyDailyAiUsage(user, 1, now), 1);
  assert.equal(applyDailyAiUsage(user, 1, now), 2);
  assert.equal(user.aiUsage.dayKey, "2026-03-05");
});

test("applyDailyAiUsage gün değişince sıfırlar", () => {
  const user = {};
  applyDailyAiUsage(user, 2, new Date("2026-03-05T23:00:00Z"));
  assert.equal(applyDailyAiUsage(user, 1, new Date("2026-03-06T00:10:00Z")), 1);
});

test("isFreeAiAllowed günlük limiti uygular", () => {
  const now = new Date("2026-03-05T10:00:00Z");
  const user = {};
  assert.equal(isFreeAiAllowed(user, 3, now), true);
  applyDailyAiUsage(user, 3, now);
  assert.equal(isFreeAiAllowed(user, 3, now), false);
});

test("isFreeAiAllowed eski günü saymaz", () => {
  const user = { aiUsage: { dayKey: "2026-03-04", count: 99 } };
  assert.equal(isFreeAiAllowed(user, 3, new Date("2026-03-05T10:00:00Z")), true);
});
