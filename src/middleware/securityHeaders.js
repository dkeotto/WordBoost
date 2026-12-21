/**
 * Savunma amaçlı yanıt başlıkları (helmet'in ihtiyacımız olan küçük alt kümesi).
 *
 * - Tüm yanıtlar: tür tahmini kapalı (nosniff).
 * - /api ve /auth: JSON ve yönlendirme döner, hiçbir zaman sayfa olarak gösterilmez;
 *   bu yüzden en sıkı CSP, çerçeveleme yasağı ve yönlendiren adres gizleme uygulanır.
 * - Cross-Origin-Resource-Policy "cross-origin": site (wordboost.com.tr) API'yi başka
 *   bir alan adından (Railway) çağırır; CORS izin listesi asıl sınırı çizer.
 */
function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  const p = String(req.path || req.url || "");
  if (p.startsWith("/api") || p.startsWith("/auth")) {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  }
  next();
}

module.exports = { securityHeaders };
