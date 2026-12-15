const crypto = require("crypto");

function timingSafeEqualHex(a, b) {
  const ha = String(a || "").trim().toLowerCase();
  const hb = String(b || "").trim().toLowerCase();
  if (!ha || !hb || ha.length !== hb.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(ha, "hex"), Buffer.from(hb, "hex"));
  } catch {
    return false;
  }
}

function verifyPaddleWebhookSignature(rawBody, signatureHeader) {
  // Paddle signature şeması genelde: "ts=...;h1=...". HMAC_SHA256(secret, `${ts}:${rawBody}`)
  const secret = String(process.env.PADDLE_WEBHOOK_SECRET || "").trim();
  if (!secret || secret.length < 10) return { ok: false, error: "PADDLE_WEBHOOK_SECRET eksik" };
  const sig = String(signatureHeader || "").trim();
  if (!sig) return { ok: false, error: "Paddle signature header yok" };

  const parts = Object.fromEntries(
    sig
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf("=");
        if (i === -1) return [p, ""];
        return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
      })
  );

  const ts = parts.ts || parts.t || "";
  const h1 = parts.h1 || parts.sig || parts.signature || "";
  if (!ts || !h1) return { ok: false, error: "Signature formatı beklenenden farklı" };

  const msg = `${ts}:${rawBody}`;
  const mac = crypto.createHmac("sha256", secret).update(msg, "utf8").digest("hex");
  return timingSafeEqualHex(mac, h1) ? { ok: true } : { ok: false, error: "Signature doğrulanamadı" };
}

module.exports = { timingSafeEqualHex, verifyPaddleWebhookSignature };
