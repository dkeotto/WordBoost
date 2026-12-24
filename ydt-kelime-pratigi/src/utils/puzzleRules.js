import { BADGES } from "../constants/badges.js";
import { PAINTINGS, RARITIES } from "../constants/paintings.js";

/** Oranlar sunucudaki src/lib/collection.js ile aynı olmalı (tests/collection.test.mjs denetler). */
export const DIFFICULTIES = {
  easy: { label: "Kolay", grid: 3, penalty: 1, odds: { common: 70, rare: 24, ultra: 5, legendary: 1 } },
  medium: { label: "Orta", grid: 4, penalty: 1, odds: { common: 45, rare: 35, ultra: 15, legendary: 5 } },
  hard: { label: "Zor", grid: 5, penalty: 3, odds: { common: 20, rare: 35, ultra: 30, legendary: 15 } },
};

export const PUZZLE_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];

export const tileCount = (difficulty) => DIFFICULTIES[difficulty].grid ** 2;

/** Cevaptan sonra açık kare sayısı: doğru 1 açar, yanlış zorluğa göre kapatır. */
export function nextOpenTiles(open, correct, difficulty) {
  if (correct) return Math.min(tileCount(difficulty), open + 1);
  return Math.max(0, open - DIFFICULTIES[difficulty].penalty);
}

/** Soru ve dört şık. Bu bulmacada sorulan kelime, havuz bitene kadar yeniden sorulmaz. */
export function buildQuestion(words, asked = new Set(), random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const fresh = words.filter((w) => !asked.has(w.term));
  const word = pick(fresh.length ? fresh : words);
  const options = [word];
  const rest = words.filter((w) => w.term !== word.term && w.meaning !== word.meaning);
  while (options.length < 4 && rest.length > 0) {
    const [other] = rest.splice(Math.floor(random() * rest.length), 1);
    if (!options.some((o) => o.meaning === other.meaning)) options.push(other);
  }
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { word, options };
}

/** Misafir oyunu için tablo (koleksiyona işlenmez). */
export function guestPainting(difficulty, paintings = PAINTINGS, random = Math.random) {
  let roll = random() * 100;
  let rarity = "common";
  for (const [name, odds] of Object.entries(DIFFICULTIES[difficulty].odds)) {
    rarity = name;
    roll -= odds;
    if (roll < 0) break;
  }
  const open = paintings.filter((p) => !p.hidden);
  const ofRarity = open.filter((p) => p.rarity === rarity);
  const pool = ofRarity.length ? ofRarity : open;
  return pool[Math.floor(random() * pool.length)];
}

export const COLLECTOR_STEPS = [3, 10, 20, 30].map((n) => ({ need: n, badge: BADGES[`collector_${n}`] }));

/** Koleksiyon özeti. Oyundan kaldırılan tablo yalnızca kazanmış olana görünür. */
export function collectionSummary(cards, paintings = PAINTINGS) {
  const shown = paintings.filter((p) => !p.hidden || cards?.[p.id]).sort((a, b) => b.value - a.value);
  const owned = shown.filter((p) => cards?.[p.id]);
  const count = owned.length;
  const reached = COLLECTOR_STEPS.filter((s) => count >= s.need);
  return {
    count,
    shown,
    total: shown.length,
    value: owned.reduce((sum, p) => sum + p.value, 0),
    title: reached.at(-1)?.badge.name || null,
    next: COLLECTOR_STEPS.find((s) => count < s.need) || null,
    byRarity: Object.keys(RARITIES).map((id) => {
      const all = shown.filter((p) => p.rarity === id);
      return { id, label: RARITIES[id].label, total: all.length, count: all.filter((p) => cards?.[p.id]).length };
    }),
  };
}

/** Profilde gösterilecek unvan: rozetlerdeki en yüksek koleksiyoner basamağı. */
export function collectorTitle(badges) {
  return COLLECTOR_STEPS.filter((s) => (badges || []).includes(s.badge.id)).at(-1)?.badge.name || null;
}
