const test = require('node:test');
const assert = require('node:assert');
const { istanbulDayKey, lastDayKeys, fillDays, clampDays } = require('../src/lib/adminInsights');

test('gün anahtarı İstanbul saatine göre', () => {
  // UTC 22:30 = İstanbul 01:30 (ertesi gün)
  assert.strictEqual(istanbulDayKey(new Date('2026-12-15T22:30:00Z')), '2026-12-16');
  assert.strictEqual(istanbulDayKey(new Date('2026-12-15T20:30:00Z')), '2026-12-15');
});

test('son N gün, bugün sonda', () => {
  const keys = lastDayKeys(7, new Date('2026-12-16T09:00:00Z'));
  assert.strictEqual(keys.length, 7);
  assert.strictEqual(keys[0], '2026-12-10');
  assert.strictEqual(keys[6], '2026-12-16');
});

test('eksik günler sıfırla dolar, aralık dışı satırlar atılır', () => {
  const keys = ['2026-12-14', '2026-12-15', '2026-12-16'];
  const rows = [{ _id: '2026-12-15', signups: 3 }, { _id: '2026-11-01', signups: 9 }];
  assert.deepStrictEqual(fillDays(rows, keys, ['signups']), [
    { day: '2026-12-14', signups: 0 },
    { day: '2026-12-15', signups: 3 },
    { day: '2026-12-16', signups: 0 }
  ]);
});

test('gün sayısı 7–90 arasında tutulur', () => {
  assert.strictEqual(clampDays('abc'), 30);
  assert.strictEqual(clampDays('3'), 7);
  assert.strictEqual(clampDays('500'), 90);
  assert.strictEqual(clampDays('14'), 14);
});
