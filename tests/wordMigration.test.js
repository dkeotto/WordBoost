const test = require('node:test');
const assert = require('node:assert');
const { plan } = require('../scripts/word-curation/migrate');
const words = require('../words_fixed');

const doc = (id, term, extra = {}) => ({ _id: id, term, meaning: 'm', hint: 'h', example: 'e', level: 'B1', ...extra });

test('kürasyon: değişmemiş kelime güncellenir, kaldırılan silinir, yeni eklenir', () => {
  const snapshot = [doc('1', 'settle'), doc('2', 'istanbul'), doc('3', 'followers')];
  const db = snapshot.map((d) => ({ ...d }));
  const target = [
    { term: 'settle', meaning: 'yerleşmek', hint: 'h', example: 'e', level: 'B1', ydt: true },
    { term: 'follower', meaning: 'takipçi', hint: 'h', example: 'e', level: 'B2', ydt: false },
    { term: 'severe', meaning: 'şiddetli', hint: 'h', example: 'e', level: 'B1', ydt: true },
  ];
  const p = plan(db, snapshot, target, [{ from: 'followers', to: 'follower' }]);

  assert.deepStrictEqual(p.updates.find((u) => u._id === '1').set, { meaning: 'yerleşmek', ydt: true });
  assert.strictEqual(p.updates.find((u) => u._id === '3').set.term, 'follower');
  assert.deepStrictEqual(p.deletes.map((d) => d.term), ['istanbul']);
  assert.deepStrictEqual(p.inserts.map((w) => w.term), ['severe']);
  assert.strictEqual(p.kept.length, 0);
});

test('kürasyon: dökümden sonra admin tarafından düzenlenen veya eklenen kelimeye dokunulmaz', () => {
  const snapshot = [doc('1', 'settle'), doc('2', 'istanbul')];
  const db = [doc('1', 'settle', { meaning: 'admin anlamı' }), doc('2', 'istanbul', { meaning: 'İstanbul (şehir)' }), doc('9', 'brandnew')];
  const target = [{ term: 'settle', meaning: 'yerleşmek', hint: 'h', example: 'e', level: 'B1', ydt: true }];
  const p = plan(db, snapshot, target);

  assert.deepStrictEqual(p.updates, [{ _id: '1', set: { ydt: true }, reason: 'admin-edit-kept' }]);
  assert.strictEqual(p.deletes.length, 0);
  assert.deepStrictEqual(p.kept.map((k) => k.term).sort(), ['brandnew', 'istanbul', 'settle']);
  assert.strictEqual(p.inserts.length, 0);
});

test('words_fixed.js: her kelimenin anlamı, örneği, geçerli seviyesi ve ydt işareti var', () => {
  const levels = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  for (const w of words) {
    assert.ok(w.term && w.meaning && w.hint && w.example, `eksik alan: ${w.term}`);
    assert.ok(levels.has(w.level), `seviye: ${w.term}`);
    assert.strictEqual(typeof w.ydt, 'boolean', `ydt: ${w.term}`);
  }
  assert.ok(words.filter((w) => w.ydt).length > 5000);
});
