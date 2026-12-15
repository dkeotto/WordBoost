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

async function requireAuth(req, res) {
  const token = req.headers.authorization;
  if (!token) {
    res.status(401).json({ error: "Token gerekli" });
    return null;
  }
  try {
    const decoded = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(404).json({ error: "Kullanıcı bulunamadı" });
      return null;
    }
    return user;
  } catch (e) {
    res.status(401).json({ error: "Auth error" });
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

module.exports = { requireAuth, requireAdmin, timingSafeEqualStrings };
