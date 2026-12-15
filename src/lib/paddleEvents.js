function parsePaddleEvent(req) {
  // Paddle event payloadları farklı sürümlerde değişebiliyor; minimum toleranslı parse
  const body = req.body || {};
  const eventType = String(body.event_type || body.eventType || body.type || "").trim();
  const data = body.data || body;
  return { eventType, data, raw: body };
}

module.exports = { parsePaddleEvent };
