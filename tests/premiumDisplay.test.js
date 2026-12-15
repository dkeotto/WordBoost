const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const utilPath = path.join(
  __dirname, '..', 'ydt-kelime-pratigi', 'src', 'utils', 'premiumDisplay.js'
);

async function load() {
  return import(pathToFileURL(utilPath).href);
}

test('isUserPremium: null/eksik → false', async () => {
  const { isUserPremium } = await load();
  assert.strictEqual(isUserPremium(null), false);
  assert.strictEqual(isUserPremium({}), false);
});

test('isUserPremium: isPremium=true → true', async () => {
  const { isUserPremium } = await load();
  assert.strictEqual(isUserPremium({ isPremium: true }), true);
});

test('isUserPremium: ileri tarih → true, geçmiş tarih → false', async () => {
  const { isUserPremium } = await load();
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  assert.strictEqual(isUserPremium({ premiumUntil: future }), true);
  assert.strictEqual(isUserPremium({ premiumUntil: past }), false);
});

test('reklamsız kural: premium kullanıcıda isUserPremium true (AdSlot/PageWithAds gizlenir)', async () => {
  const { isUserPremium } = await load();
  const premiumUser = { isPremium: true };
  const freeUser = { isPremium: false, premiumUntil: null };
  assert.strictEqual(isUserPremium(premiumUser), true);
  assert.strictEqual(isUserPremium(freeUser), false);
});

test('hasUnlimitedAiClient: aiPlus entitlement → true', async () => {
  const { hasUnlimitedAiClient } = await load();
  assert.strictEqual(hasUnlimitedAiClient({ entitlements: { aiPlus: true } }), true);
  assert.strictEqual(hasUnlimitedAiClient({ entitlements: { aiPlus: false } }), false);
  assert.strictEqual(hasUnlimitedAiClient(null), false);
});
