const test = require('node:test');
const assert = require('node:assert');
const { buildUserSearchFilter, escapeRegex } = require('../src/lib/userSearch');

test('geçerli arama düz metin filtresi üretir', () => {
  const f = buildUserSearchFilter('doruk');
  assert.deepStrictEqual(f.$or[0], { username: { $regex: 'doruk', $options: 'i' } });
  assert.deepStrictEqual(f.$or[1], { nickname: { $regex: 'doruk', $options: 'i' } });
});

test('regex özel karakterleri kaçışlanır (ReDoS / enjeksiyon yok)', () => {
  const f = buildUserSearchFilter('(a+)+$');
  const pattern = f.$or[0].username.$regex;
  assert.strictEqual(pattern, '\\(a\\+\\)\\+\\$');
  assert.ok(new RegExp(pattern).test('(a+)+$'), 'kaçışlanmış desen metni birebir eşleşmeli');
  assert.ok(!new RegExp(pattern).test('aaaa'), 'kaçışlanmış desen regex gibi davranmamalı');
});

test('escapeRegex . * ? [ ] gibi karakterleri kaçışlar', () => {
  assert.strictEqual(escapeRegex('a.b*c?[d]'), 'a\\.b\\*c\\?\\[d\\]');
});

test('çok kısa, çok uzun, boş veya metin olmayan sorgu aranmaz', () => {
  assert.strictEqual(buildUserSearchFilter(undefined), null);
  assert.strictEqual(buildUserSearchFilter(''), null);
  assert.strictEqual(buildUserSearchFilter('   '), null);
  assert.strictEqual(buildUserSearchFilter('a'), null);
  assert.strictEqual(buildUserSearchFilter('x'.repeat(31)), null);
  assert.strictEqual(buildUserSearchFilter(['ab', 'cd']), null);
  assert.strictEqual(buildUserSearchFilter({ $ne: null }), null);
});

test('baştaki/sondaki boşluk kırpılır', () => {
  assert.strictEqual(buildUserSearchFilter('  ali  ').$or[0].username.$regex, 'ali');
});

test('profil adresi kullanıcı adını harf büyüklüğüne bakmadan birebir arar', () => {
  const { buildProfileLookup } = require('../src/lib/userSearch');
  const f = buildProfileLookup('DkeOtto');
  assert.deepStrictEqual(f, { username: { $regex: '^DkeOtto$', $options: 'i' } });
  assert.ok(new RegExp(f.username.$regex, 'i').test('dkeotto'));
  assert.ok(!new RegExp(f.username.$regex, 'i').test('dkeotto2'));
  // Özel karakterler regex olarak yorumlanmaz
  assert.strictEqual(buildProfileLookup('a.b').username.$regex, '^a\\.b$');
  assert.strictEqual(buildProfileLookup(''), null);
  assert.strictEqual(buildProfileLookup('x'.repeat(65)), null);
  assert.strictEqual(buildProfileLookup(['dkeotto']), null);
});
