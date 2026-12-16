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

/**
 * /profile/<kullanıcı adı> adresi için filtre: adın tamamı, harf büyüklüğüne bakmadan.
 * @param {unknown} rawUsername req.params.username
 * @returns {object|null}
 */
function buildProfileLookup(rawUsername) {
  if (typeof rawUsername !== 'string') return null;
  if (rawUsername.length < 1 || rawUsername.length > 64) return null;
  return { username: { $regex: '^' + escapeRegex(rawUsername) + '$', $options: 'i' } };
}

module.exports = { buildUserSearchFilter, buildProfileLookup, escapeRegex, MIN_QUERY_LENGTH, MAX_QUERY_LENGTH };
