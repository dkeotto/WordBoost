const { randomUUID } = require('crypto');

/** Her isteğe korelasyon ID'si atar (X-Request-Id varsa onu kullanır) ve yanıt başlığına ekler. */
function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id = (Array.isArray(incoming) ? incoming[0] : incoming) || randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = { requestId };
