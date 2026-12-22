/**
 * E-posta doğrulama ve şifre sıfırlama kodları.
 * Hesap başına sınır: bir kod için en fazla 5 deneme, saatte en fazla 5 yeni kod.
 */
const crypto = require('crypto');

const CODE_TTL_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

/** Kullanıcıya yeni kod yazar (kaydetmez). Saatlik sınır dolduysa null. */
function issueCode(user, now = Date.now()) {
  const start = user.verificationWindowStart ? new Date(user.verificationWindowStart).getTime() : 0;
  if (now - start >= CODE_TTL_MS) {
    user.verificationWindowStart = new Date(now);
    user.verificationSends = 0;
  }
  if ((user.verificationSends || 0) >= MAX_SENDS_PER_HOUR) return null;
  user.verificationSends = (user.verificationSends || 0) + 1;
  user.verificationAttempts = 0;
  user.verificationCode = String(crypto.randomInt(100000, 1000000));
  user.verificationCodeExpires = new Date(now + CODE_TTL_MS);
  return user.verificationCode;
}

/**
 * Deneme hakkını veritabanında tek adımda düşer; aynı anda gelen istekler sınırı aşamaz.
 * @returns {Promise<'ok'|'invalid'|'locked'>}
 */
async function checkCode(User, userId, code, now = Date.now()) {
  const fresh = await User.findOneAndUpdate(
    { _id: userId, verificationAttempts: { $not: { $gte: MAX_ATTEMPTS } } },
    { $inc: { verificationAttempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!fresh) return 'locked';
  const expires = fresh.verificationCodeExpires ? new Date(fresh.verificationCodeExpires).getTime() : 0;
  if (!code || !fresh.verificationCode || expires < now) return 'invalid';
  return fresh.verificationCode === code ? 'ok' : 'invalid';
}

function clearCode(user) {
  user.verificationCode = undefined;
  user.verificationCodeExpires = undefined;
  user.verificationAttempts = 0;
}

module.exports = { issueCode, checkCode, clearCode, MAX_ATTEMPTS, MAX_SENDS_PER_HOUR, CODE_TTL_MS };
