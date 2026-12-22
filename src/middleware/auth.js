const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { User } = require('../models');
const { JWT_SECRET, getAdminJwtSecret } = require('../config');
const { getAuthTokenFromHeader } = require('../lib/authToken');

function timingSafeEqualStrings(a, b) {
  const sa = String(a ?? "");
  const sb = String(b ?? "");
  if (!sa || !sb || sa.length !== sb.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(sa, "utf8"), Buffer.from(sb, "utf8"));
  } catch {
    return false;
  }
}

/** Şifre değiştikten önce verilmiş oturum mu? (JWT iat saniye cinsindendir) */
function isSessionRevoked(decoded, user) {
  if (!user?.passwordChangedAt) return false;
  return (decoded.iat || 0) < Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
}

/**
 * İstekteki oturumun kullanıcısını döner; olmazsa yanıtı yazıp null döner.
 * 401 yalnızca oturum geçersizse verilir (istemci buna göre çıkış yapar); veritabanı hatası 500'dür.
 */
async function requireAuth(req, res, select) {
  if (!req.headers.authorization) {
    res.status(401).json({ error: "Token gerekli" });
    return null;
  }
  let decoded;
  try {
    decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
  } catch {
    res.status(401).json({ error: "Oturumun süresi doldu. Tekrar giriş yap." });
    return null;
  }
  try {
    const query = User.findById(decoded.id);
    const user = await (select ? query.select(`${select} passwordChangedAt`) : query);
    if (!user) {
      res.status(404).json({ error: "Kullanıcı bulunamadı" });
      return null;
    }
    if (isSessionRevoked(decoded, user)) {
      res.status(401).json({ error: "Şifren değiştiği için oturum kapandı. Tekrar giriş yap." });
      return null;
    }
    return user;
  } catch (e) {
    console.error("requireAuth error:", e);
    res.status(500).json({ error: "Sunucu hatası" });
    return null;
  }
}

function requireAdmin(req, res, next) {
  const adminToken = req.headers['x-admin-token'];
  if (adminToken) {
    try {
      const decoded = jwt.verify(adminToken, getAdminJwtSecret());
      if (decoded && decoded.typ === 'wb_admin' && decoded.sub === 'panel') {
        return next();
      }
    } catch (_) {
      /* süresi dolmuş veya imza uyuşmuyor */
    }
  }

  const secret = process.env.ADMIN_SECRET;
  if (secret && String(secret).trim().length >= 12 && timingSafeEqualStrings(req.headers['x-admin-key'], secret)) {
    return next();
  }

  return res.status(401).json({
    error: adminToken
      ? 'Admin oturumu geçersiz veya süresi doldu. Tekrar giriş yap.'
      : 'Yetkisiz (admin girişi veya geçerli X-Admin-Key gerekli)'
  });
}

module.exports = { requireAuth, isSessionRevoked, requireAdmin, timingSafeEqualStrings };
