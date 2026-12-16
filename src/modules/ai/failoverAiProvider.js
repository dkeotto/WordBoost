const metrics = require("./aiProviderMetrics");

function isRetryableRateLimit(err) {
  const s = err?.status ?? err?.statusCode;
  if (s === 429) return true;
  const msg = String(err?.message || "").toLowerCase();
  // NVIDIA: model kuyruğu dolu ("queue max_wait_ms limit reached") — bir süre bu modeli atla.
  if (msg.includes("max_wait_ms") || (msg.includes("queue") && msg.includes("limit reached"))) return true;
  return msg.includes("rate_limit") || msg.includes("too many requests");
}

/** İlk uç başarısız olunca diğer uca geç: 429, geçersiz anahtar (401/403), sunucu hatası (5xx). */
function shouldTryNextProvider(err) {
  if (isRetryableRateLimit(err)) return true;
  const s = err?.status ?? err?.statusCode;
  if (s === 401 || s === 403) return true;
  if (typeof s === "number" && s >= 500 && s < 600) return true;
  // Model adı yanlış veya kaldırılmışsa (404) sıradaki sağlayıcı denenir.
  if (s === 404) return true;
  const raw = String(err?.message || "");
  const low = raw.toLowerCase();
  if (low.includes("invalid_api_key") || low.includes("invalid api key")) return true;
  if (/^401\b/.test(raw.trim())) return true;
  return false;
}

/**
 * @param {{ id: string, client: { createMessage: Function, createMessageStream: Function }, model: string }[]} legs - tam iki eleman [groq, gateway]
 * @param {{ primary: 'groq' | 'ai_gateway' }} opts
 */
function createFailoverAiProvider(legs, opts = {}) {
  const list = Array.isArray(legs) ? legs.filter((x) => x && x.client && x.model) : [];
  const primary = list.some((l) => l.id === opts.primary) ? opts.primary : "groq";
  if (list.length < 2) {
    throw new Error("failoverAiProvider: en az iki sağlayıcı gerekli");
  }

  /** Önce birincil uç, sonra listedeki sırayla diğerleri; limitte olanlar en sona. */
  function orderedLegs() {
    const first = list.find((l) => l.id === primary) || list[0];
    const all = [first, ...list.filter((l) => l !== first)];
    const now = Date.now();
    const free = all.filter((l) => metrics.getRateLimitedUntil(l.id) <= now);
    const blocked = all.filter((l) => metrics.getRateLimitedUntil(l.id) > now);
    return [...free, ...blocked];
  }

  async function createMessage(params) {
    const order = orderedLegs();
    let lastErr = null;
    for (const leg of order) {
      const startedAt = Date.now();
      try {
        const resp = await leg.client.createMessage({ ...params, model: leg.model });
        const took = Date.now() - startedAt;
        try {
          const h = resp?._wbResponseHeaders;
          metrics.recordSuccess(leg.id, h || null, took);
        } catch (_) {
          metrics.recordSuccess(leg.id, null, took);
        }
        return { ...resp, wbLog: { provider: leg.id, model: leg.model } };
      } catch (e) {
        lastErr = e;
        if (isRetryableRateLimit(e)) {
          metrics.recordRateLimit(leg.id, e);
          continue;
        }
        if (shouldTryNextProvider(e)) {
          metrics.recordError(leg.id, e);
          continue;
        }
        metrics.recordError(leg.id, e);
        throw e;
      }
    }
    if (lastErr) throw lastErr;
    throw new Error("AI sağlayıcı yok");
  }

  async function createMessageStream(params) {
    const order = orderedLegs();
    let lastErr = null;
    for (const leg of order) {
      const startedAt = Date.now();
      try {
        const inner = await leg.client.createMessageStream({ ...params, model: leg.model });
        const wbStreamMeta = { provider: leg.id, model: leg.model };
        async function* gen() {
          // Kullanıcının beklediği süre: ilk metin parçası gelene kadar geçen zaman.
          let firstTextMs = null;
          try {
            for await (const ev of inner) {
              if (firstTextMs == null && ev?.type === "content_block_delta") firstTextMs = Date.now() - startedAt;
              yield ev;
            }
            metrics.recordSuccess(leg.id, null, firstTextMs ?? Date.now() - startedAt);
          } catch (e) {
            if (isRetryableRateLimit(e)) metrics.recordRateLimit(leg.id, e);
            else metrics.recordError(leg.id, e);
            throw e;
          }
        }
        return {
          wbStreamMeta,
          async *[Symbol.asyncIterator]() {
            yield* gen();
          },
        };
      } catch (e) {
        lastErr = e;
        if (isRetryableRateLimit(e)) {
          metrics.recordRateLimit(leg.id, e);
          continue;
        }
        if (shouldTryNextProvider(e)) {
          metrics.recordError(leg.id, e);
          continue;
        }
        metrics.recordError(leg.id, e);
        throw e;
      }
    }
    if (lastErr) throw lastErr;
    throw new Error("AI sağlayıcı yok");
  }

  return { createMessage, createMessageStream };
}

module.exports = { createFailoverAiProvider, isRetryableRateLimit, shouldTryNextProvider };
