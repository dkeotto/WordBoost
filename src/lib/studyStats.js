/**
 * Cevap, seri ve rozet kuralları. Puanı sunucu hesaplar: istemci yalnızca
 * "bildim / bilmedim" der; bir istek en fazla bir cevap sayılır.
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

module.exports = { CLIENT_AWARDABLE_BADGES, normalizeAnswer, nextStreak, istanbulClock, newlyEarnedBadges };
