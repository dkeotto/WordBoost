const test = require("node:test");
const assert = require("node:assert/strict");
const { createFailoverAiProvider } = require("../src/modules/ai/failoverAiProvider");
const { createAiGatewayFetchProvider } = require("../src/modules/ai/providers/aiGatewayFetchProvider");
const { formatAiError } = require("../src/modules/ai/createAiProvider");

const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; });

const sse = (...items) => new Response(items.map((x) => `data: ${typeof x === "string" ? x : JSON.stringify(x)}\n\n`).join(""), { status: 200 });
const text = (t) => ({ choices: [{ delta: { content: t } }] });
const ok = () => sse(text("mer"), text("haba"), "[DONE]");
const onAbort = (o, fn) => o.signal.addEventListener("abort", () => fn(o.signal.reason));
const json = (status, body) => new Response(JSON.stringify(body), { status });

const failures = {
  "yanıt gelmiyor": (o) => new Promise((_, no) => onAbort(o, no)),
  "akış açıldı ama veri yok": (o) => new Response(new ReadableStream({ start(c) { onAbort(o, (r) => c.error(r)); } })),
  "200 içinde hata": () => sse({ error: { message: "queue max_wait_ms limit reached", code: 503 } }, "[DONE]"),
  "boş cevap": () => sse({ choices: [{ delta: {} }] }, "[DONE]"),
  "400 DEGRADED": () => json(400, { detail: "DEGRADED function cannot be invoked" }),
  "410 kaldırılmış model": () => json(410, { detail: "Gone" }),
  "ağ hatası": () => { throw new TypeError("fetch failed"); },
};

let n = 0;
function setup(first, second = ok, limits = {}) {
  n += 1;
  const calls = [];
  global.fetch = async (_url, o) => {
    const { model } = JSON.parse(o.body);
    calls.push(model);
    return (model === "a" ? first : second)(o);
  };
  const client = createAiGatewayFetchProvider({ apiKey: "k", baseURL: "https://x/v1" });
  const provider = createFailoverAiProvider(
    ["a", "b"].map((model) => ({ id: `t${n}_${model}`, client, model })),
    { primary: `t${n}_a`, hedgeMs: 20, firstTextMs: 60, idleMs: 60, messageMs: 40, ...limits }
  );
  return { provider, calls };
}
const params = { messages: [{ role: "user", content: "selam" }] };
async function read(stream) {
  let out = "";
  for await (const ev of stream) if (ev.type === "content_block_delta") out += ev.delta.text;
  return out;
}

for (const [name, fail] of Object.entries(failures)) {
  test(`${name}: cevap sıradaki modelden gelir`, async () => {
    const { provider, calls } = setup(fail);
    const stream = await provider.createMessageStream(params);
    assert.equal(await read(stream), "merhaba");
    assert.equal(stream.wbStreamMeta.model, "b");
    assert.deepEqual([...new Set(calls)], ["a", "b"]);
  });
}

test("yanıt vermeyen model bir sonraki istekte sona atılır", async () => {
  const { provider, calls } = setup(failures["yanıt gelmiyor"]);
  await read(await provider.createMessageStream(params));
  await read(await provider.createMessageStream(params));
  assert.deepEqual(calls, ["a", "b", "b"]);
});

const after = (ms, t) => (o) => new Promise((yes, no) => {
  const timer = setTimeout(() => yes(sse(text(t), "[DONE]")), ms);
  onAbort(o, (r) => { clearTimeout(timer); no(r); });
});

test("ilk model yavaşsa beklenmez, hızlı olan cevaplar ve yavaş istek kapatılır", async () => {
  let closed = false;
  const slow = (o) => { onAbort(o, () => { closed = true; }); return after(2000, "yavaş")(o); };
  const { provider, calls } = setup(slow, ok, { firstTextMs: 5000 });
  const t = Date.now();
  assert.equal(await read(await provider.createMessageStream(params)), "merhaba");
  assert.ok(Date.now() - t < 1000);
  assert.equal(closed, true);
  await read(await provider.createMessageStream(params));
  assert.deepEqual(calls, ["a", "b", "b"]);
});

test("hepsi yavaşsa hata yerine ilk yetişenin cevabı gelir", async () => {
  const { provider } = setup(after(150, "ilk"), after(1500, "ikinci"), { firstTextMs: 5000 });
  assert.equal(await read(await provider.createMessageStream(params)), "ilk");
});

test("ilk model hızlıysa ikinci modele istek gitmez", async () => {
  const { provider, calls } = setup(ok);
  await read(await provider.createMessageStream(params));
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(calls, ["a"]);
});

test("yavaş da olsa cevap veren model sonraki istekte sona atılır", async () => {
  const { provider, calls } = setup(after(260, "geç"), after(120, "x"), { hedgeMs: 200, firstTextMs: 5000 });
  assert.equal(await read(await provider.createMessageStream(params)), "geç");
  assert.equal(await read(await provider.createMessageStream(params)).then(() => calls[2]), "b");
});

test("limiti küçük modele eski mesajlar çıkarılıp kısa istek gider", async () => {
  let sent;
  const client = { createMessage: async (p) => { sent = p; return { content: [{ type: "text", text: "ok" }] }; } };
  const provider = createFailoverAiProvider([{ id: "kucuk", client, model: "m", maxTokens: 50, maxInputChars: 25 }]);
  const m = (role, content) => ({ role, content });
  await provider.createMessage({ max_tokens: 4096, system: "12345", messages: [m("user", "a".repeat(10)), m("assistant", "b".repeat(10)), m("user", "c".repeat(10))] });
  assert.equal(sent.max_tokens, 50);
  assert.deepEqual(sent.messages, [m("user", "c".repeat(10))]);
  await provider.createMessage({ messages: [m("user", "z".repeat(99))] });
  assert.equal(sent.messages.length, 1);
});

test("bütün modeller aksarsa boş cevap yerine hata verilir", async () => {
  const { provider } = setup(failures["boş cevap"], failures["yanıt gelmiyor"]);
  await assert.rejects(() => provider.createMessageStream(params));
});

test("cevap yarıda donarsa beklemez, hata verir ve baştan başlamaz", async () => {
  const { provider, calls } = setup((o) => new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(text("yarım"))}\n\n`)); onAbort(o, (r) => c.error(r)); },
  })));
  const stream = await provider.createMessageStream(params);
  await assert.rejects(() => read(stream));
  assert.deepEqual(calls, ["a"]);
});

test("okuyan vazgeçerse modele giden istek kapatılır", async () => {
  let closed = false;
  const { provider } = setup((o) => new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(text("x"))}\n\n`)); onAbort(o, () => { closed = true; }); },
  })));
  for await (const _ of await provider.createMessageStream(params)) break;
  assert.equal(closed, true);
});

test("akışsız istek de sıradaki modele geçer", async () => {
  const answer = () => json(200, { choices: [{ message: { content: "tamam" } }] });
  for (const fail of [failures["yanıt gelmiyor"], failures["ağ hatası"], failures["400 DEGRADED"], () => json(200, { choices: [] })]) {
    const { provider } = setup(fail, answer);
    assert.equal((await provider.createMessage(params)).content[0].text, "tamam");
  }
});

test("bir modelin 400 hatası düşünmeyi kapatma ayarını kalıcı silmez", async () => {
  const bodies = [];
  global.fetch = async (_u, o) => {
    const b = JSON.parse(o.body);
    bodies.push(b);
    return b.model === "a" ? json(400, {}) : ok();
  };
  const p = createAiGatewayFetchProvider({ apiKey: "k", baseURL: "https://x/v1", extraBody: { ek: 1 } });
  await assert.rejects(() => p.createMessageStream({ ...params, model: "a" }));
  await read(await p.createMessageStream({ ...params, model: "b" }));
  assert.equal(bodies.at(-1).ek, 1);
});

test("öğrenciye sağlayıcı ayrıntısı yerine anlaşılır mesaj gösterilir", () => {
  for (const name of ["multi_failover", "premium_gemini_pro", "failover"]) {
    for (const status of [401, 429, 500, undefined]) {
      const f = formatAiError(Object.assign(new Error("gateway_stream_error"), { status }), name);
      assert.match(f.message, /Yapay zekâ şu an yanıt veremiyor/);
      assert.ok(f.http >= 429);
    }
  }
});
