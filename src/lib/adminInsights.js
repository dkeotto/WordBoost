// Admin "Genel bakış" için gün gün seriler. Günler İstanbul saatine göre.

const TZ = 'Europe/Istanbul';

/** İstanbul saatine göre "YYYY-MM-DD". */
function istanbulDayKey(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Son `days` günün anahtarları, en eski başta, bugün sonda. */
function lastDayKeys(days, now = new Date()) {
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(istanbulDayKey(new Date(now.getTime() - i * 86400000)));
  }
  return [...new Set(out)];
}

/**
 * Aggregate sonucundaki eksik günleri sıfırla doldurur.
 * @param {Array<{_id:string}>} rows  _id = gün anahtarı
 * @param {string[]} keys
 * @param {string[]} fields  sayısal alanlar
 */
function fillDays(rows, keys, fields) {
  const map = new Map((rows || []).map((r) => [String(r._id), r]));
  return keys.map((day) => {
    const r = map.get(day) || {};
    const item = { day };
    for (const f of fields) item[f] = Number(r[f]) || 0;
    return item;
  });
}

function clampDays(v, def = 30) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(90, Math.max(7, n));
}

module.exports = { TZ, istanbulDayKey, lastDayKeys, fillDays, clampDays };
