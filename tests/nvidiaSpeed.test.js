const test = require("node:test");
const assert = require("node:assert/strict");
const { createAiGatewayFetchProvider } = require("../src/modules/ai/providers/aiGatewayFetchProvider");

const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; delete process.env.NVIDIA_API_KEY; delete process.env.NVIDIA_MODEL; });

function sse(chunks) {
  const text = chunks.map((c) => `data: ${JSON.stringify(c)}\r\n\r\n`).join("") + "data: [DONE]\r\n\r\n";
  return new Response(text, { status: 200, headers: { "content-type": "text/event-stream" } });
}

test("NVIDIA istekleri düşünme modunu kapatır", async () => {
  const bodies = [];
  global.fetch = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 });
  };
  process.env.NVIDIA_API_KEY = "test-nv";
  process.env.NVIDIA_MODEL = "a/b";
  delete require.cache[require.resolve("../src/modules/ai/createAiProvider")];
  const ai = require("../src/modules/ai/createAiProvider");
  const rt = ai.createStandardAiRuntime();
  await rt.provider.createMessage({ model: "a/b", messages: [{ role: "user", content: "hi" }] });
  assert.equal(bodies[0].chat_template_kwargs.enable_thinking, false);
});

test("Model ek ayarı reddederse (400) ayarsız bir kez daha denenir", async () => {
  const bodies = [];
  global.fetch = async (url, init) => {
    const b = JSON.parse(init.body);
    bodies.push(b);
    if (b.chat_template_kwargs) return new Response(JSON.stringify({ error: { message: "unknown field" } }), { status: 400 });
    return sse([{ choices: [{ delta: { content: "mer" } }] }, { choices: [{ delta: { content: "haba" } }] }]);
  };
  const p = createAiGatewayFetchProvider({ apiKey: "k", baseURL: "https://x/v1", extraBody: { chat_template_kwargs: { enable_thinking: false } } });
  const stream = await p.createMessageStream({ model: "m", messages: [{ role: "user", content: "hi" }] });
  let text = "";
  for await (const ev of stream) if (ev.type === "content_block_delta") text += ev.delta.text;
  assert.equal(text, "merhaba");
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].chat_template_kwargs, undefined);
});

test("Başarılı çağrının süresi admin verisine yazılır", async () => {
  const metrics = require("../src/modules/ai/aiProviderMetrics");
  metrics.initAiMetricsMeta({ legIds: ["speed_leg"], failoverPrimary: "speed_leg", runtimeName: "x" });
  metrics.recordSuccess("speed_leg", null, 1234);
  const row = metrics.getAiAdminSnapshot({}).legs.find((l) => l.id === "speed_leg");
  assert.equal(row.lastLatencyMs, 1234);
});
