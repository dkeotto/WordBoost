const test = require("node:test");
const assert = require("node:assert/strict");

const ENV_KEYS = ["NVIDIA_API_KEY", "NVIDIA_MODEL", "GROQ_API_KEY", "AI_GATEWAY_API_KEY", "GEMINI_API_KEY_1", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "AI_PROVIDER"];

function freshRuntime(env) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  delete require.cache[require.resolve("../src/modules/ai/createAiProvider")];
  return require("../src/modules/ai/createAiProvider");
}

function mockFetch(calls, { status = 200 } = {}) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), model: body.model, auth: init.headers.Authorization });
    const json = status === 200
      ? { choices: [{ message: { content: "merhaba" } }], usage: { prompt_tokens: 3, completion_tokens: 1 } }
      : { error: { message: "boom" } };
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  };
}

const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; for (const k of ENV_KEYS) delete process.env[k]; });

test("NVIDIA anahtarı varsa sohbet önce NVIDIA'ya gider", async () => {
  const calls = [];
  global.fetch = mockFetch(calls);
  const ai = freshRuntime({ NVIDIA_API_KEY: "test-nv", GROQ_API_KEY: "test-groq" });
  const { provider } = ai.createStandardAiRuntime();
  const res = await provider.createMessage({ system: "s", messages: [{ role: "user", content: "hi" }] });
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(calls[0].model, "moonshotai/kimi-k3.1-pro");
  assert.equal(calls[0].auth, "Bearer test-nv");
  assert.equal(res.content[0].text, "merhaba");
  assert.equal(res.wbLog.provider, "nvidia");
});

test("NVIDIA_MODEL ile model değiştirilebilir ve tek başına çalışır", async () => {
  const calls = [];
  global.fetch = mockFetch(calls);
  const ai = freshRuntime({ NVIDIA_API_KEY: "test-nv", NVIDIA_MODEL: "qwen/qwen4-35b-a3b" });
  const rt = ai.createStandardAiRuntime();
  assert.equal(rt.name, "nvidia");
  assert.equal(ai.getAiModel("nvidia"), "qwen/qwen4-35b-a3b");
  await rt.provider.createMessage({ model: ai.getAiModel(rt.name), messages: [{ role: "user", content: "hi" }] });
  assert.equal(calls[0].model, "qwen/qwen4-35b-a3b");
});

test("Premium kullanıcı da önce NVIDIA'yı kullanır", async () => {
  const calls = [];
  global.fetch = mockFetch(calls);
  const ai = freshRuntime({ NVIDIA_API_KEY: "test-nv", GEMINI_API_KEY_2: "test-gem" });
  const { provider } = ai.createPremiumAiRuntime();
  const res = await provider.createMessage({ messages: [{ role: "user", content: "hi" }] });
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(res.wbLog.provider, "nvidia");
});
