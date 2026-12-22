const test = require('node:test');
const assert = require('node:assert/strict');
const { issueCode, checkCode, MAX_ATTEMPTS, MAX_SENDS_PER_HOUR, CODE_TTL_MS } = require('../src/lib/verificationCodes');

/** findOneAndUpdate'in atomik "sınır altındaysa artır" davranışı */
const fakeUser = (doc) => ({
  findOneAndUpdate: async () => {
    if ((doc.verificationAttempts || 0) >= MAX_ATTEMPTS) return null;
    doc.verificationAttempts = (doc.verificationAttempts || 0) + 1;
    return { ...doc };
  },
});

test('doğru kod kabul edilir, süresi dolmuş ya da boş kod edilmez', async () => {
  const doc = {};
  const code = issueCode(doc, 1000);
  assert.match(code, /^\d{6}$/);
  assert.equal(await checkCode(fakeUser(doc), 'u', code, 2000), 'ok');
  assert.equal(await checkCode(fakeUser(doc), 'u', code, 1001 + CODE_TTL_MS), 'invalid');
  assert.equal(await checkCode(fakeUser({}), 'u', '', 1000), 'invalid');
});

test('5 yanlıştan sonra doğru kod da geçmez; yeni kod açar', async () => {
  const doc = {};
  let code = issueCode(doc, 1000);
  const wrong = code === '111111' ? '222222' : '111111';
  const all = await Promise.all(Array.from({ length: 20 }, () => checkCode(fakeUser(doc), 'u', wrong, 2000)));
  assert.equal(all.filter((r) => r === 'invalid').length, MAX_ATTEMPTS);
  assert.equal(await checkCode(fakeUser(doc), 'u', code, 2000), 'locked');
  code = issueCode(doc, 3000);
  assert.equal(await checkCode(fakeUser(doc), 'u', code, 3000), 'ok');
});

test('saatte en fazla 5 kod istenebilir', () => {
  const doc = {};
  const t0 = Date.parse('2026-03-10T10:00:00Z');
  for (let i = 0; i < MAX_SENDS_PER_HOUR; i += 1) assert.ok(issueCode(doc, t0 + i));
  assert.equal(issueCode(doc, t0 + 1000), null);
  assert.ok(issueCode(doc, t0 + CODE_TTL_MS));
});
