/**
 * Google OAuth dönüşü için tek kullanımlık, kısa ömürlü giriş kodları.
 *
 * Callback JWT'yi adres çubuğuna koymak yerine burada rastgele bir kod üretir;
 * frontend kodu POST /api/auth/exchange ile JWT'ye çevirir. Kod ilk kullanımda
 * silinir, süresi (varsayılan 60 sn) dolunca geçersizdir.
 *
 * Bellekte tutulur: tek süreçli sunucuda yeterli; süreç yeniden başlarsa
 * bekleyen kodlar düşer ve kullanıcı tekrar "Google ile giriş" yapar.
 */
const crypto = require('crypto');

const DEFAULT_TTL_MS = 60 * 1000;
const MAX_PENDING = 10000;

function createOAuthCodeStore({ ttlMs = DEFAULT_TTL_MS, now = Date.now } = {}) {
  const codes = new Map(); // code -> { userId, expiresAt }

  function sweep() {
    const t = now();
    for (const [code, entry] of codes) {
      if (entry.expiresAt <= t) codes.delete(code);
    }
  }

  function issue(userId) {
    if (userId === undefined || userId === null || userId === '') {
      throw new Error('userId gerekli');
    }
    sweep();
    // Aşırı birikmeye karşı: en eski kayıtları at (Map ekleme sırasını korur).
    while (codes.size >= MAX_PENDING) {
      codes.delete(codes.keys().next().value);
    }
    const code = crypto.randomBytes(32).toString('base64url');
    codes.set(code, { userId: String(userId), expiresAt: now() + ttlMs });
    return code;
  }

  /** Kodu tüketir: geçerliyse userId döner, değilse null. Her durumda kod silinir. */
  function consume(code) {
    if (typeof code !== 'string' || !code) return null;
    const entry = codes.get(code);
    if (!entry) return null;
    codes.delete(code);
    if (entry.expiresAt <= now()) return null;
    return entry.userId;
  }

  return { issue, consume, size: () => codes.size };
}

const oauthCodes = createOAuthCodeStore();

module.exports = { createOAuthCodeStore, oauthCodes, DEFAULT_TTL_MS };
