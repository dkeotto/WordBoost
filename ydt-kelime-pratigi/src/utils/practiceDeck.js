/** Çalışma destesi: seviye süzme ve odadaki herkes için aynı sıralama. */

const LEVEL_GROUPS = {
  "A1-A2": ["A1", "A2"],
  "B1-B2": ["B1", "B2"],
  "B1-C2": ["B1", "B2", "C1", "C2"],
  "C1-C2": ["C1", "C2"],
};

export function filterByLevel(words, level) {
  if (level === "YDT") return words.filter((w) => w.ydt === true);
  if (level === "ALL" || level === "CUSTOM") return words;
  const levels = LEVEL_GROUPS[level] || [level];
  return words.filter((w) => levels.includes(w.level));
}

/** FNV-1a: aynı metin her cihazda aynı sayıyı verir. */
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Benzer metinler yan yana düşmesin
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}

/**
 * Oda koduna göre karışık ama herkeste aynı sıra. Kelimenin yeri yalnızca kendisine ve
 * oda koduna bağlıdır; listesi bir kelime eski kalan cihazda da sıra bozulmaz.
 */
export function buildRoomDeck(words, roomCode, level) {
  return filterByLevel(words, level)
    .map((word) => ({ word, key: hash(`${roomCode}:${word.term}`) }))
    .sort((a, b) => a.key - b.key || (a.word.term < b.word.term ? -1 : 1))
    .map((x) => x.word);
}

/** Yöneticinin kartı bu destede kaçıncı sırada? Kelime yoksa gönderilen sıra kullanılır. */
export function roomCardIndex(deck, card) {
  if (!card || deck.length === 0) return 0;
  const byTerm = card.term ? deck.findIndex((w) => w.term === card.term) : -1;
  if (byTerm >= 0) return byTerm;
  return Math.min(Math.max(0, card.wordIndex || 0), deck.length - 1);
}
