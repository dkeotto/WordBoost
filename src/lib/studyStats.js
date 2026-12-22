/**
 * Cevap, seri ve rozet kuralları. Puanı sunucu hesaplar: istemci yalnızca
 * "bildim / bilmedim" der; bir istek en fazla bir cevap, bir soru günde bir kez sayılır.
 * Günler ve saatler Türkiye saatine göredir (sunucu UTC'de çalışır).
 */
const { BADGES } = require('../constants/badges');
const { TZ, istanbulDayKey } = require('./adminInsights');

const DAY_MS = 86400000;
/** İstemcinin kendi isteyebildiği rozetler; geri kalanını yalnızca sunucu verir. */
const CLIENT_AWARDABLE_BADGES = [BADGES.PAINTER.id];

/** @returns {{known:0|1, unknown:0|1}|null} geçersiz istekte null */
function normalizeAnswer(body) {
  if (Number(body?.known) > 0) return { known: 1, unknown: 0 };
  if (Number(body?.unknown) > 0) return { known: 0, unknown: 1 };
  return null;
}

const SCORED_MODULES = ['synonyms', 'phrasal', 'speaking', 'draw'];
/** Bir günde puan yazılabilecek en fazla soru. */
const DAILY_SCORE_LIMIT = 1000;

const cleanKey = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/**
 * Cevaplanan sorunun kimliği: aynı kimlik günde bir kez puan yazar.
 * @returns {string|null} soru belli değilse null
 */
function scoringKey(body) {
  const module = cleanKey(body?.module);
  const isWord = !module || module === 'words';
  if (!isWord && !SCORED_MODULES.includes(module)) return null;
  const item = cleanKey(isWord ? body?.wordTerm : body?.item);
  if (!item || item.length >= 200) return null;
  return `${isWord ? 'words' : module}:${item}`;
}

/**
 * Cevabı, bu soru bugün henüz sayılmadıysa sayar. Denetim ve artış tek sorgudadır;
 * aynı anda gelen iki istekten yalnızca biri sayılır.
 * @returns güncel kullanıcı ya da (tekrar / günlük sınır) null
 */
async function scoreAnswerOnce(User, user, key, answer, now = new Date()) {
  const dayKey = istanbulDayKey(now);
  await User.updateOne(
    { _id: user._id, 'scored.dayKey': { $ne: dayKey } },
    { $set: { scored: { dayKey, keys: [] } } }
  );
  return User.findOneAndUpdate(
    {
      _id: user._id,
      'scored.dayKey': dayKey,
      'scored.keys': { $ne: key },
      [`scored.keys.${DAILY_SCORE_LIMIT - 1}`]: { $exists: false },
    },
    {
      $inc: { 'stats.studied': 1, 'stats.known': answer.known, 'stats.unknown': answer.unknown },
      $set: { streak: nextStreak(user, now), lastStudyDate: now },
      $push: { 'scored.keys': key },
    },
    { returnDocument: 'after' }
  ).select('stats streak badges');
}

function nextStreak({ streak, lastStudyDate }, now = new Date()) {
  const current = Number(streak) || 0;
  if (!lastStudyDate) return 1;
  const last = istanbulDayKey(new Date(lastStudyDate));
  if (last === istanbulDayKey(now)) return Math.max(1, current);
  if (last === istanbulDayKey(new Date(now.getTime() - DAY_MS))) return current + 1;
  return 1;
}

function istanbulClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hour: 'numeric', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return { hour: Number(get('hour')), weekend: ['Sat', 'Sun'].includes(get('weekday')) };
}

/** Kullanıcının hak ettiği ama henüz almadığı rozetler. */
function newlyEarnedBadges({ stats, streak, badges }, now = new Date()) {
  const known = Number(stats?.known) || 0;
  const { hour, weekend } = istanbulClock(now);
  const rules = [
    [BADGES.STREAK_3, streak >= 3],
    [BADGES.STREAK_7, streak >= 7],
    [BADGES.STREAK_30, streak >= 30],
    [BADGES.KNOWN_100, known >= 100],
    [BADGES.KNOWN_500, known >= 500],
    [BADGES.KNOWN_1000, known >= 1000],
    [BADGES.NIGHT_OWL, hour < 5],
    [BADGES.EARLY_BIRD, hour >= 5 && hour < 9],
    [BADGES.WEEKEND_WARRIOR, weekend],
  ];
  const owned = new Set(badges || []);
  return rules.filter(([b, ok]) => ok && !owned.has(b.id)).map(([b]) => b);
}

module.exports = { CLIENT_AWARDABLE_BADGES, DAILY_SCORE_LIMIT, normalizeAnswer, scoringKey, scoreAnswerOnce, nextStreak, istanbulClock, newlyEarnedBadges };
