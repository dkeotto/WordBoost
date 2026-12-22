const metrics = require("./aiProviderMetrics");

function isRetryableRateLimit(err) {
  const s = err?.status ?? err?.statusCode;
  if (s === 429) return true;
  const msg = String(err?.message || "").toLowerCase();
  // NVIDIA: model kuyruğu dolu ("queue max_wait_ms limit reached") — bir süre bu modeli atla.
  if (msg.includes("max_wait_ms") || (msg.includes("queue") && msg.includes("limit reached"))) return true;
  return msg.includes("rate_limit") || msg.includes("too many requests");
}

/** Süre dolunca `onTimeout` çağrılır ve hata verilir; bekleyen işin sonucu yok sayılır. */
function withTimeout(promise, ms, onTimeout) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Model ${Math.round(ms / 1000)} saniyede yanıt vermedi`);
      err.code = "AI_TIMEOUT";
      reject(err);
      onTimeout?.(err);
    }, Math.max(0, ms));
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function emptyAnswerError() {
  const err = new Error("Model boş cevap verdi");
  err.code = "AI_EMPTY";
  return err;
}

/** Modelin sınırına sığdırır: cevap uzunluğunu kısar, en eski mesajları çıkarır (son mesaj hep kalır). */
function fitToLeg(params, leg) {
  const out = { ...params, model: leg.model };
  if (leg.maxTokens) out.max_tokens = Math.min(params.max_tokens || leg.maxTokens, leg.maxTokens);
  if (leg.maxInputChars && Array.isArray(params.messages)) {
    const size = (m) => String(m.content || "").length;
    let total = String(params.system || "").length + params.messages.reduce((sum, m) => sum + size(m), 0);
    let start = 0;
    while (total > leg.maxInputChars && start < params.messages.length - 1) {
      total -= size(params.messages[start]);
      start += 1;
    }
    while (start < params.messages.length - 1 && start > 0 && params.messages[start].role !== "user") start += 1;
    out.messages = params.messages.slice(start);
  }
  return out;
}

const isText = (ev) => ev?.type === "content_block_delta" && Boolean(ev.delta?.text);

/**
 * Bir model hata verir ya da boş dönerse sıradaki denenir. Akışta model `hedgeMs` içinde yazmaya
 * başlamazsa sıradaki de aynı anda çalıştırılır; ilk yazan kullanılır, diğerleri kapatılır.
 * Akışta geçiş yalnızca ilk metin gelmeden yapılır; sonrasında cevap baştan başlamasın diye hata verilir.
 * @param {{ id: string, client: { createMessage: Function, createMessageStream: Function }, model: string }[]} legs
 * @param {{ primary: string, hedgeMs?: number, firstTextMs?: number, idleMs?: number, messageMs?: number, slowMs?: number }} opts
 */
function createFailoverAiProvider(legs, opts = {}) {
  const list = Array.isArray(legs) ? legs.filter((x) => x && x.client && x.model) : [];
  const { primary, hedgeMs = 5_000, firstTextMs = 90_000, idleMs = 20_000, messageMs = 45_000, slowMs = 30 * 60_000 } = opts;
  if (!list.length) {
    throw new Error("failoverAiProvider: en az bir sağlayıcı gerekli");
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

  /** Yavaş model `slowMs` boyunca sona atılır ki her istek onu yeniden beklemesin. */
  function recordSlow(leg, waitedMs) {
    metrics.deprioritize(leg.id, slowMs, `Model ${Math.round(waitedMs / 1000)} saniyede yazmaya başlamadı`);
  }

  /** Limite takılan model kısa, yanıt vermeyen model daha uzun süre sona atılır. */
  function recordFailure(leg, e) {
    if (e?.code === "AI_TIMEOUT") metrics.deprioritize(leg.id, slowMs, e.message);
    else if (isRetryableRateLimit(e)) metrics.recordRateLimit(leg.id, e);
    else metrics.recordError(leg.id, e);
  }

  async function tryLegs(attempt) {
    let lastErr = null;
    for (const leg of orderedLegs()) {
      try {
        return await attempt(leg);
      } catch (e) {
        lastErr = e;
        recordFailure(leg, e);
      }
    }
    throw lastErr;
  }

  function createMessage(params) {
    return tryLegs(async (leg) => {
      const startedAt = Date.now();
      const ctrl = new AbortController();
      const resp = await withTimeout(
        leg.client.createMessage({ ...fitToLeg(params, leg), signal: ctrl.signal }),
        messageMs,
        (e) => ctrl.abort(e)
      );
      if (!resp?.content?.some((c) => c?.text)) throw emptyAnswerError();
      metrics.recordSuccess(leg.id, resp._wbResponseHeaders || null, Date.now() - startedAt);
      return { ...resp, wbLog: { provider: leg.id, model: leg.model } };
    });
  }

  /** Bir modeli başlatır ve ilk metni bekler. */
  function startLeg(leg, params) {
    const startedAt = Date.now();
    const ctrl = new AbortController();
    const abort = (e) => ctrl.abort(e);
    const open = async () => {
      const inner = await leg.client.createMessageStream({ ...fitToLeg(params, leg), signal: ctrl.signal });
      const it = inner[Symbol.asyncIterator]();
      for (;;) {
        const { value, done } = await it.next();
        if (done) throw emptyAnswerError();
        if (isText(value)) return { it, first: value, firstMs: Date.now() - startedAt };
      }
    };
    return { leg, startedAt, abort, ready: withTimeout(open(), firstTextMs, abort) };
  }

  /** İlk yazan modeli döndürür. Hata gelince hemen, yavaşlıkta `hedgeMs` sonra sıradaki de başlar. */
  function raceLegs(params) {
    const waiting = orderedLegs();
    const running = new Set();
    return new Promise((resolve, reject) => {
      let timer = null;
      let settled = false;

      function startNext() {
        clearTimeout(timer);
        const leg = waiting.shift();
        if (!leg) return;
        const run = startLeg(leg, params);
        running.add(run);
        if (waiting.length) timer = setTimeout(startNext, hedgeMs);
        run.ready.then(
          (opened) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            running.delete(run);
            for (const slow of running) {
              const waited = Date.now() - slow.startedAt;
              if (waited >= hedgeMs) recordSlow(slow.leg, waited);
              slow.abort();
            }
            resolve({ ...opened, leg, abort: run.abort });
          },
          (e) => {
            if (settled) return;
            running.delete(run);
            recordFailure(leg, e);
            if (waiting.length) startNext();
            else if (!running.size) {
              settled = true;
              reject(e);
            }
          }
        );
      }
      startNext();
    });
  }

  async function createMessageStream(params) {
    const { leg, it, first, firstMs, abort } = await raceLegs(params);

    async function* gen() {
      let finished = false;
      try {
        yield first;
        for (;;) {
          const { value, done } = await withTimeout(it.next(), idleMs, abort);
          if (done) break;
          yield value;
        }
        finished = true;
        metrics.recordSuccess(leg.id, null, firstMs);
        if (firstMs >= hedgeMs) recordSlow(leg, firstMs);
      } catch (e) {
        recordFailure(leg, e);
        throw e;
      } finally {
        if (!finished) abort();
      }
    }
    return { wbStreamMeta: { provider: leg.id, model: leg.model }, [Symbol.asyncIterator]: gen };
  }

  return { createMessage, createMessageStream };
}

module.exports = { createFailoverAiProvider, isRetryableRateLimit };
