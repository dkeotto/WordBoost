/**
 * Resim bulmaca koleksiyonu. Tabloyu sunucu seçer ve bulmaca bitince karta işler;
 * istemci hangi tabloyu kazandığını söyleyemez.
 */
const { BADGES } = require('../constants/badges');
const { PAINTINGS } = require('../constants/paintings');

/** Ön yüzdeki ydt-kelime-pratigi/src/utils/puzzleRules.js ile aynı olmalı. */
const DIFFICULTIES = {
  easy: { tiles: 9, odds: { common: 70, rare: 24, ultra: 5, legendary: 1 } },
  medium: { tiles: 16, odds: { common: 45, rare: 35, ultra: 15, legendary: 5 } },
  hard: { tiles: 25, odds: { common: 20, rare: 35, ultra: 30, legendary: 15 } },
};

/** Her cevaptan sonra oyun 1,5 sn bekler; bundan hızlı bitirilmiş bulmaca gerçek değildir. */
const MIN_MS_PER_TILE = 1200;

const COLLECTOR_STEPS = [
  [3, BADGES.COLLECTOR_3], [10, BADGES.COLLECTOR_10], [20, BADGES.COLLECTOR_20], [30, BADGES.COLLECTOR_30],
];

const isDifficulty = (d) => typeof d === 'string' && Object.hasOwn(DIFFICULTIES, d);

/** Önce nadirlik çekilir, sonra o nadirlikte henüz olmayan bir tablo (hepsi varsa herhangi biri). */
function pickPainting(difficulty, owned = {}, random = Math.random, paintings = PAINTINGS) {
  let roll = random() * 100;
  let rarity = 'common';
  for (const [name, odds] of Object.entries(DIFFICULTIES[difficulty].odds)) {
    rarity = name;
    roll -= odds;
    if (roll < 0) break;
  }
  const ids = Object.keys(paintings);
  const ofRarity = ids.filter((id) => paintings[id] === rarity);
  const pool = ofRarity.length ? ofRarity : ids;
  const missing = pool.filter((id) => !owned?.[id]);
  const from = missing.length ? missing : pool;
  return from[Math.floor(random() * from.length)];
}

/** Bulmacayı başlatır. Yarım bırakılan bulmaca aynı tabloyla sürer; bırakıp yeniden nadir kart aranamaz. */
async function startPuzzle(User, user, difficulty, now = new Date(), paintings = PAINTINGS) {
  const painting = user.puzzles?.[difficulty]?.painting || pickPainting(difficulty, user.artCards, Math.random, paintings);
  await User.updateOne({ _id: user._id }, { $set: { [`puzzles.${difficulty}`]: { painting, startedAt: now } } });
  return painting;
}

function collectionBadges(cardCount, owned = []) {
  const earned = [BADGES.PAINTER, ...COLLECTOR_STEPS.filter(([n]) => cardCount >= n).map(([, b]) => b)];
  return earned.filter((b) => !owned.includes(b.id));
}

/** Bitirilen bulmacanın kartını bir kez ekler. @returns {null|object} başlatılmamış ya da çok hızlıysa null */
async function finishPuzzle(User, user, difficulty, now = new Date()) {
  const game = user.puzzles?.[difficulty];
  if (!game) return null;
  if (now - new Date(game.startedAt) < DIFFICULTIES[difficulty].tiles * MIN_MS_PER_TILE) return null;
  const card = `artCards.${game.painting}`;
  const updated = await User.findOneAndUpdate(
    { _id: user._id, [`puzzles.${difficulty}.painting`]: game.painting, [`puzzles.${difficulty}.startedAt`]: game.startedAt },
    { $inc: { [`${card}.n`]: 1 }, $min: { [`${card}.at`]: now }, $unset: { [`puzzles.${difficulty}`]: 1 } },
    { returnDocument: 'after' }
  ).select('artCards badges');
  if (!updated) return null;

  const newBadges = collectionBadges(Object.keys(updated.artCards).length, updated.badges);
  if (newBadges.length > 0) {
    await User.updateOne({ _id: user._id }, { $addToSet: { badges: { $each: newBadges.map((b) => b.id) } } });
  }
  return {
    painting: game.painting,
    copies: updated.artCards[game.painting].n,
    cards: updated.artCards,
    badges: [...updated.badges, ...newBadges.map((b) => b.id)],
    newBadges,
  };
}

module.exports = { DIFFICULTIES, isDifficulty, pickPainting, startPuzzle, finishPuzzle, collectionBadges };
