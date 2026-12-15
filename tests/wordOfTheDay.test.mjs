import test from 'node:test';
import assert from 'node:assert';
import {
  WOTD_ENTRIES,
  WOTD_START,
  istanbulDateKey,
  wordOfTheDay,
  entryForDate,
  entryBySlug,
  pastEntries,
  wotdSlug,
  lastAppearance,
} from '../ydt-kelime-pratigi/src/utils/wordOfTheDay.js';
import { LEARNING_TIPS } from '../ydt-kelime-pratigi/src/data/learningTips.js';

test('havuzda 90 benzersiz kelime var ve her kayıt eksiksiz', () => {
  assert.strictEqual(WOTD_ENTRIES.length, 90);
  const slugs = new Set(WOTD_ENTRIES.map((e) => wotdSlug(e.term)));
  assert.strictEqual(slugs.size, 90);
  for (const e of WOTD_ENTRIES) {
    for (const key of ['term', 'ipa', 'pos', 'level', 'tr', 'def', 'tip', 'exam']) {
      assert.ok(typeof e[key] === 'string' && e[key].trim(), `${e.term}: ${key} eksik`);
    }
    assert.strictEqual(e.ex.length, 3, `${e.term}: 3 örnek olmalı`);
    for (const [en, tr] of e.ex) assert.ok(en && tr, `${e.term}: örnek çevirisi eksik`);
    assert.ok(e.col.length >= 3, `${e.term}: en az 3 kalıp`);
    assert.ok(e.syn.length >= 2, `${e.term}: en az 2 eş anlamlı`);
    assert.strictEqual(e.q.o.length, 4, `${e.term}: 4 seçenek`);
    assert.ok(e.q.a >= 0 && e.q.a < 4, `${e.term}: doğru cevap sırası`);
    assert.strictEqual(new Set(e.q.o).size, 4, `${e.term}: seçenekler tekrar ediyor`);
    assert.match(e.q.s, /____/, `${e.term}: soru cümlesinde boşluk yok`);
    assert.ok(e.q.why, `${e.term}: açıklama eksik`);
    assert.ok(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(e.level), `${e.term}: seviye`);
  }
});

test('İstanbul saatine göre gün anahtarı', () => {
  // 15 Aralık 21:30 UTC = 16 Aralık 00:30 İstanbul
  assert.strictEqual(istanbulDateKey(new Date('2026-12-15T21:30:00Z')), '2026-12-16');
  assert.strictEqual(istanbulDateKey(new Date('2026-12-16T20:59:00Z')), '2026-12-16');
});

test('ilk gün mitigate, sonra sırayla döner ve 90 günde başa sarar', () => {
  assert.strictEqual(WOTD_START, '2026-12-16');
  assert.strictEqual(entryForDate('2026-12-16').term, 'mitigate');
  assert.strictEqual(entryForDate('2026-12-17').term, WOTD_ENTRIES[1].term);
  assert.strictEqual(entryForDate('2027-03-16').term, 'mitigate'); // 90 gün sonra
  assert.strictEqual(entryForDate('2026-12-15').term, WOTD_ENTRIES[89].term); // başlangıçtan önce
  assert.strictEqual(wordOfTheDay(new Date('2026-12-16T09:00:00Z')).term, 'mitigate');
});

test('slug ile kelime bulunur, bilinmeyen slug null döner', () => {
  assert.strictEqual(entryBySlug('Mitigate').term, 'mitigate');
  assert.strictEqual(entryBySlug('yok-boyle-bir-kelime'), null);
  assert.strictEqual(wotdSlug('Mitigate '), 'mitigate');
});

test('geçmiş günler bugünden geriye doğru ve başlangıçtan öncesini göstermez', () => {
  const list = pastEntries('2026-12-18', 7);
  assert.deepStrictEqual(list.map((d) => d.date), ['2026-12-17', '2026-12-16']);
  assert.strictEqual(list[1].entry.term, 'mitigate');
  assert.strictEqual(pastEntries('2027-01-30', 5).length, 5);
});

test('bir kelimenin en son göründüğü gün bulunur', () => {
  assert.strictEqual(lastAppearance('mitigate', '2026-12-20'), '2026-12-16');
  assert.strictEqual(lastAppearance(WOTD_ENTRIES[3].term, '2026-12-20'), '2026-12-19');
  assert.strictEqual(lastAppearance(WOTD_ENTRIES[10].term, '2026-12-20'), null); // henüz gelmedi
});

test('öğrenme kartları dolu', () => {
  assert.ok(LEARNING_TIPS.length >= 30);
  for (const t of LEARNING_TIPS) assert.ok(t.title && t.body && t.kind);
});
