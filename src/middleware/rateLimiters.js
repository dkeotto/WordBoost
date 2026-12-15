const rateLimit = require('express-rate-limit');

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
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

// Genel API hız sınırı (IP başına) — brute-force / auth spray'e karşı
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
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

module.exports = { aiLimiter, apiLimiter, authLimiter, searchLimiter };
