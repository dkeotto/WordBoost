const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');
const { getAuthTokenFromHeader } = require('../lib/authToken');

/**
 * Giriş yapmış kullanıcı hesabına göre, diğerleri IP'ye göre sayılır.
 * Böylece aynı okul ağındaki öğrenciler ortak sınırı paylaşmaz.
 * İmza doğrulanır; uydurma bir token yeni bir sayaç açamaz.
 */
function userOrIpKey(req) {
  if (req.headers.authorization) {
    try {
      const { id } = jwt.verify(getAuthTokenFromHeader(req), JWT_SECRET);
      if (id) return `user:${id}`;
    } catch {
      /* geçersiz oturum: IP'ye göre say */
    }
  }
  return ipKeyGenerator(req.ip);
}

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: userOrIpKey,
  validate: { trustProxy: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "rate_limit",
      message: "Çok fazla istek. Lütfen bir dakika bekleyin.",
      retryAfter: 60,
    });
  },
});

// Genel API hız sınırı (hesap ya da IP başına)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  keyGenerator: userOrIpKey,
  standardHeaders: true,
  legacyHeaders: false,
  // Vercel → Railway iki hop olduğundan trust proxy bilinçli olarak true;
  // uyarı logunu kapat (altyapı topolojisi gereği).
  validate: { trustProxy: false },
  handler: (req, res) => {
    res.status(429).json({
      error: "rate_limit",
      message: "Çok fazla istek. Lütfen daha sonra tekrar deneyin.",
      retryAfter: 900,
    });
  },
});

// Kimlik doğrulama uçları: brute-force / şifre denemesi koruması (IP başına)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  handler: (req, res) => {
    res.status(429).json({
      error: "rate_limit",
      message: "Çok fazla deneme. Lütfen 15 dakika sonra tekrar deneyin.",
      retryAfter: 900,
    });
  },
});

// Herkese açık kullanıcı araması: yazarken arama yapıldığı için dakikalık pencere (IP başına)
const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  handler: (req, res) => {
    res.status(429).json({
      error: "rate_limit",
      message: "Çok fazla arama. Lütfen biraz sonra tekrar deneyin.",
      retryAfter: 60,
    });
  },
});

// Cevap kaydı: arayüz iki cevap arasında ~0,8 sn bekletir; bunun üstü elle çalışma değildir.
const answerLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  keyGenerator: userOrIpKey,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  handler: (req, res) => {
    res.status(429).json({ error: "rate_limit", message: "Çok hızlı cevap gönderiliyor.", retryAfter: 60 });
  },
});

// Yönetim paneli girişi: yalnızca başarısız denemeler sayılır
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  handler: (req, res) => {
    res.status(429).json({ error: "Çok fazla deneme. 15 dakika sonra tekrar dene.", retryAfter: 900 });
  },
});

module.exports = { aiLimiter, apiLimiter, authLimiter, searchLimiter, answerLimiter, adminLoginLimiter, userOrIpKey };
