const test = require("node:test");
const assert = require("node:assert/strict");
const { isPremiumUser, hasUnlimitedAiMode } = require("../src/lib/premium");

const NOW = Date.parse("2026-01-01T00:00:00Z");

test("isPremiumUser: ileri tarih premium", () => {
  assert.equal(isPremiumUser({ premiumUntil: "2026-06-01T00:00:00Z" }, NOW), true);
});

test("isPremiumUser: geçmiş tarih premium değil", () => {
  assert.equal(isPremiumUser({ premiumUntil: "2025-06-01T00:00:00Z" }, NOW), false);
});

test("isPremiumUser: boş/geçersiz değer false", () => {
  assert.equal(isPremiumUser({}, NOW), false);
  assert.equal(isPremiumUser(null, NOW), false);
  assert.equal(isPremiumUser(undefined, NOW), false);
});

test("hasUnlimitedAiMode: aiPlus entitlement", () => {
  assert.equal(hasUnlimitedAiMode({ entitlements: { aiPlus: true } }, NOW), true);
  assert.equal(hasUnlimitedAiMode({ entitlements: { aiPlus: false } }, NOW), false);
  assert.equal(hasUnlimitedAiMode({}, NOW), false);
});

test("hasUnlimitedAiMode: premium abonelik de sınırsız", () => {
  assert.equal(hasUnlimitedAiMode({ premiumUntil: "2026-06-01T00:00:00Z" }, NOW), true);
});
