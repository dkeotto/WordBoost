import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoomDeck, filterByLevel, roomCardIndex } from '../ydt-kelime-pratigi/src/utils/practiceDeck.js';

const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const words = Array.from({ length: 300 }, (_, i) => ({ term: `word${i}`, level: levels[i % 6], ydt: i % 2 === 0 }));
const terms = (d) => d.map((w) => w.term);

test('aynı odadaki herkes, listesi farklı sırada gelse de aynı desteyi görür', () => {
  const a = buildRoomDeck(words, 'ABC123', 'B1-B2');
  const b = buildRoomDeck([...words].reverse(), 'ABC123', 'B1-B2');
  assert.deepEqual(terms(a), terms(b));
  assert.equal(a.length, 100);
  assert.notDeepEqual(terms(a), terms(buildRoomDeck(words, 'XYZ789', 'B1-B2')));
  assert.notDeepEqual(terms(a), terms(filterByLevel(words, 'B1-B2')));
});

test('listesi eski kalan cihaz yöneticinin kelimesini bulur', () => {
  const host = buildRoomDeck(words, 'ABC123', 'ALL');
  const stale = buildRoomDeck(words.filter((w) => w.term !== host[0].term), 'ABC123', 'ALL');
  assert.equal(stale[roomCardIndex(stale, { wordIndex: 9, term: host[9].term })].term, host[9].term);
  assert.equal(roomCardIndex(stale, { wordIndex: 9999, term: 'yok' }), stale.length - 1);
  assert.equal(roomCardIndex([], { wordIndex: 3 }), 0);
});

test('seviye süzgeci', () => {
  assert.equal(filterByLevel(words, 'YDT').length, 150);
  assert.equal(filterByLevel(words, 'C2').length, 50);
  assert.equal(filterByLevel(words, 'B1-C2').length, 200);
  assert.equal(filterByLevel(words, 'ALL').length, 300);
});
