/**
 * Herkese açık kullanıcı araması için güvenli sorgu üretimi.
 * Kullanıcı girdisi regex olarak yorumlanmaz (ReDoS / regex enjeksiyonu yok),
 * yalnızca düz metin olarak aranır.
 */
const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 30;

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @param {unknown} rawQuery req.query.q (dizi / nesne gelebilir)
 * @returns {object|null} Mongo filtresi; arama yapılmaması gerekiyorsa null
 */
function buildUserSearchFilter(rawQuery) {
  if (typeof rawQuery !== 'string') return null;
  const q = rawQuery.trim();
  if (q.length < MIN_QUERY_LENGTH || q.length > MAX_QUERY_LENGTH) return null;

  const pattern = escapeRegex(q);
  return {
    $or: [
      { username: { $regex: pattern, $options: 'i' } },
      { nickname: { $regex: pattern, $options: 'i' } },
    ],
  };
}

module.exports = { buildUserSearchFilter, escapeRegex, MIN_QUERY_LENGTH, MAX_QUERY_LENGTH };
