const { createAnthropicProvider } = require("./providers/anthropicProvider");
const { createGroqProvider, createOpenAiChatProvider } = require("./providers/groqProvider");
const { createAiGatewayFetchProvider } = require("./providers/aiGatewayFetchProvider");
const { createFailoverAiProvider } = require("./failoverAiProvider");
const metrics = require("./aiProviderMetrics");

const DEFAULT_GATEWAY_BASE = "https://ai-gateway.vercel.sh/v1";
const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
// Sırayla denenir. Kimi en güçlüsü ama ücretsiz katmanda kuyruğu sık doluyor,
// bu yüzden daha hızlı modeller önde.
const DEFAULT_NVIDIA_MODELS = "qwen/qwen4-35b-a3b,z-ai/glm-5.3-flash,moonshotai/kimi-k3.1-pro";

const GROQ_BASE = "https://api.groq.com/openai/v1";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_GEMINI_MODEL = "gemini-helium";
// Groq limiti her model için ayrıdır; ilkinin hakkı dolunca ikincisi kullanılır.
const DEFAULT_GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
// Groq'un 16.08.2026'da kapattığı modeller: Railway'de adları kalmışsa yok sayılır.
const RETIRED_GROQ_MODELS = new Set(["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]);

/** GROQ_MODEL virgülle ayrılmış bir liste olabilir. */
function getGroqModels() {
  const list = String(process.env.GROQ_MODEL || "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => m && !RETIRED_GROQ_MODELS.has(m));
  return list.length ? [...new Set(list)] : DEFAULT_GROQ_MODELS;
}

function groqLegId(i) {
  return i === 0 ? "groq" : `groq_${i + 1}`;
}

/** Ücretsiz katman dakikada 8 bin token ile sınırlı; istek buna sığacak kadar kısaltılır. */
function buildGroqLegs() {
  const key = String(process.env.GROQ_API_KEY || "").trim();
  if (!key) return [];
  const client = createAiGatewayFetchProvider({
    apiKey: key,
    baseURL: GROQ_BASE,
    extraBody: { reasoning_effort: "low" },
  });
  return getGroqModels().map((model, i) => ({
    id: groqLegId(i),
    client,
    model,
    maxTokens: 2048,
    maxInputChars: 15_000,
  }));
}

// ─── NVIDIA (build.nvidia.com, OpenAI uyumlu) ──────────────────────────────
function getNvidiaKey() {
  return String(process.env.NVIDIA_API_KEY || "").trim();
}

/** NVIDIA_MODEL virgülle ayrılmış bir liste olabilir: "model-a, model-b". */
function getNvidiaModels() {
  const raw = String(process.env.NVIDIA_MODEL || "").trim() || DEFAULT_NVIDIA_MODELS;
  const list = raw.split(",").map((m) => m.trim()).filter(Boolean);
  return [...new Set(list)];
}

function getNvidiaModel() {
  return getNvidiaModels()[0];
}

function nvidiaLegId(i) {
  return i === 0 ? "nvidia" : `nvidia_${i + 1}`;
}

function buildNvidiaLegs() {
  const key = getNvidiaKey();
  if (!key) return [];
  // Düşünen (reasoning) modeller cevaptan önce uzun süre içten düşünür ve kullanıcı
  // bu sürede boş ekran görür. Sohbet için düşünme kapatılır.
  const client = createAiGatewayFetchProvider({
    apiKey: key,
    baseURL: NVIDIA_BASE,
    extraBody: { chat_template_kwargs: { enable_thinking: false, thinking: false } },
  });
  return getNvidiaModels().map((model, i) => ({ id: nvidiaLegId(i), client, model }));
}

function normalizeAnthropicApiKey(raw) {
  let s = String(raw || "").trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

function getGatewayKey() {
  return String(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY || "").trim();
}

function getGatewayModel() {
  return String(process.env.AI_GATEWAY_MODEL || process.env.VERCEL_AI_GATEWAY_MODEL || "openai/gpt-4o-mini").trim();
}

function getGatewayBase() {
  const u = String(process.env.AI_GATEWAY_BASE_URL || process.env.VERCEL_AI_GATEWAY_BASE_URL || DEFAULT_GATEWAY_BASE).trim();
  return u.replace(/\/$/, "");
}

function failoverDisabled() {
  const v = String(process.env.AI_FAILOVER || "").toLowerCase();
  return v === "0" || v === "false" || v === "off";
}

function getFailoverPrimary() {
  const p = String(process.env.AI_FAILOVER_PRIMARY || "groq").toLowerCase();
  return p === "gateway" || p === "ai_gateway" || p === "vercel" ? "ai_gateway" : "groq";
}

// ─── Gemini key helpers ─────────────────────────────────────────────────────
function getGeminiKey(n) {
  return String(process.env[`GEMINI_API_KEY_${n}`] || "").trim();
}

function getGeminiModel() {
  return String(process.env.GEMINI_MODEL || "").trim() || DEFAULT_GEMINI_MODEL;
}

/** Gemini uçları; hepsi aynı modeli farklı anahtarlarla kullanır. */
function buildGeminiLegs(keys) {
  return keys
    .filter(({ n }) => getGeminiKey(n))
    .map(({ id, n }) => ({
      id,
      client: createAiGatewayFetchProvider({
        apiKey: getGeminiKey(n),
        baseURL: GEMINI_BASE,
        extraBody: { reasoning_effort: "minimal" },
      }),
      model: getGeminiModel(),
    }));
}

const GEMINI_STANDARD_KEYS = [{ id: "gemini_flash_1", n: 1 }, { id: "gemini_flash_3", n: 3 }];
const GEMINI_PREMIUM_KEYS = [{ id: "gemini_pro", n: 2 }, ...GEMINI_STANDARD_KEYS];

/** Hızlı olan önde: Groq, NVIDIA'nın ilk modeli, Gemini, diğer NVIDIA modelleri, AI Gateway. */
function buildLegs(geminiKeys) {
  const [firstNvidia, ...otherNvidia] = buildNvidiaLegs();
  const legs = [...buildGroqLegs()];
  if (firstNvidia) legs.push(firstNvidia);
  legs.push(...buildGeminiLegs(geminiKeys), ...otherNvidia);
  const gatewayKey = getGatewayKey();
  if (gatewayKey) {
    legs.push({
      id: "ai_gateway",
      client: createAiGatewayFetchProvider({ apiKey: gatewayKey, baseURL: getGatewayBase() }),
      model: getGatewayModel(),
    });
  }
  return legs;
}

/**
 * AI_PROVIDER=groq | anthropic | ai_gateway
 * İki anahtar (GROQ + AI_GATEWAY) ve AI_FAILOVER kapalı değilse otomatik yedekleme.
 */
function createAiRuntime() {
  const groqKey = String(process.env.GROQ_API_KEY || "").trim();
  const anthropicKey = normalizeAnthropicApiKey(process.env.ANTHROPIC_API_KEY);
  const gatewayKey = getGatewayKey();
  const mode = String(process.env.AI_PROVIDER || "").toLowerCase();

  if (mode === "anthropic") {
    metrics.initAiMetricsMeta({ legIds: ["anthropic"], failoverPrimary: "groq", runtimeName: "anthropic" });
    return {
      provider: createAnthropicProvider({ apiKey: anthropicKey }),
      name: "anthropic",
    };
  }

  const useFailover = Boolean(groqKey && gatewayKey && !failoverDisabled());
  if (useFailover) {
    const primary = getFailoverPrimary();
    const groqLeg = {
      id: "groq",
      client: createOpenAiChatProvider({
        apiKey: groqKey,
        missingKeyMessage: "GROQ_API_KEY eksik",
      }),
      model: getGroqModels()[0],
    };
    const gwLeg = {
      id: "ai_gateway",
      client: createAiGatewayFetchProvider({
        apiKey: gatewayKey,
        baseURL: getGatewayBase(),
      }),
      model: getGatewayModel(),
    };
    const provider = createFailoverAiProvider([groqLeg, gwLeg], { primary });
    metrics.initAiMetricsMeta({ legIds: ["groq", "ai_gateway"], failoverPrimary: primary, runtimeName: "failover" });
    return { provider, name: "failover" };
  }

  if (mode === "groq") {
    metrics.initAiMetricsMeta({ legIds: ["groq"], failoverPrimary: "groq", runtimeName: "groq" });
    return {
      provider: createGroqProvider({ apiKey: groqKey }),
      name: "groq",
    };
  }

  if (mode === "ai_gateway" || mode === "gateway") {
    metrics.initAiMetricsMeta({ legIds: ["ai_gateway"], failoverPrimary: "ai_gateway", runtimeName: "ai_gateway" });
    return {
      provider: createAiGatewayFetchProvider({
        apiKey: gatewayKey,
        baseURL: getGatewayBase(),
      }),
      name: "ai_gateway",
    };
  }

  if (groqKey) {
    metrics.initAiMetricsMeta({ legIds: ["groq"], failoverPrimary: "groq", runtimeName: "groq" });
    return {
      provider: createGroqProvider({ apiKey: groqKey }),
      name: "groq",
    };
  }

  if (gatewayKey) {
    metrics.initAiMetricsMeta({ legIds: ["ai_gateway"], failoverPrimary: "ai_gateway", runtimeName: "ai_gateway" });
    return {
      provider: createAiGatewayFetchProvider({
        apiKey: gatewayKey,
        baseURL: getGatewayBase(),
      }),
      name: "ai_gateway",
    };
  }

  metrics.initAiMetricsMeta({ legIds: ["anthropic"], failoverPrimary: "groq", runtimeName: "anthropic" });
  return {
    provider: createAnthropicProvider({ apiKey: anthropicKey }),
    name: "anthropic",
  };
}

function runtimeFromLegs(legs, multiName) {
  if (!legs.length) return createAiRuntime();
  const legIds = legs.map((l) => l.id);
  const name = legs.length > 1 ? multiName : legIds[0];
  metrics.initAiMetricsMeta({ legIds, failoverPrimary: legIds[0], runtimeName: name });
  return { provider: createFailoverAiProvider(legs, { primary: legIds[0] }), name };
}

/** Tanımlı bütün anahtarlarla standart havuz. */
function createStandardAiRuntime() {
  return runtimeFromLegs(buildLegs(GEMINI_STANDARD_KEYS), "multi_failover");
}

/** Premium abonelik: aynı havuza ikinci Gemini anahtarı da eklenir. */
function createPremiumAiRuntime() {
  if (!getGeminiKey(2)) return createStandardAiRuntime();
  return runtimeFromLegs(buildLegs(GEMINI_PREMIUM_KEYS), "premium_gemini_pro");
}

function getAiModel(providerName) {
  if (providerName === "nvidia") {
    return getNvidiaModel();
  }
  if (providerName === "groq") {
    return getGroqModels()[0];
  }
  if (providerName === "ai_gateway") {
    return getGatewayModel();
  }
  if (providerName === "failover") {
    return getFailoverPrimary() === "ai_gateway" ? getGatewayModel() : getGroqModels()[0];
  }
  return String(process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022");
}

const GROQ_AUTH_HELP =
  "Groq API anahtarı geçersiz. console.groq.com → API Keys üzerinden anahtar oluştur; Railway’de GROQ_API_KEY güncelle ve yeniden deploy et.";

const GROQ_RATE_HELP =
  "Groq ücretsiz katman hız limiti aşıldı. Bir süre sonra tekrar dene veya console.groq.com üzerinden limit/plan kontrol et.";

const GATEWAY_AUTH_HELP =
  "Vercel AI Gateway anahtarı geçersiz. Vercel Dashboard → AI Gateway → API Keys; Railway’de AI_GATEWAY_API_KEY güncelle.";

const GATEWAY_RATE_HELP =
  "AI Gateway hız veya kota limiti. Vercel AI Gateway kullanımını kontrol et; yedek olarak Groq tanımlıysa otomatik denenir.";

// Birden çok model denenir; öğrenciye anahtar ya da sağlayıcı ayrıntısı gösterilmez (ayrıntı yönetim panelinde).
const FAILOVER_RUNTIMES = new Set(["failover", "multi_failover", "premium_gemini_pro"]);
const FAILOVER_EXHAUSTED = "Yapay zekâ şu an yanıt veremiyor. Birkaç dakika sonra tekrar dene.";

function formatAiError(err, providerName) {
  const msg = String(err?.message || "");
  const status = err?.status ?? err?.statusCode;

  if (FAILOVER_RUNTIMES.has(providerName)) {
    return { http: status === 429 ? 429 : 503, code: "ai_unavailable", message: FAILOVER_EXHAUSTED };
  }

  if (providerName === "nvidia") {
    if (status === 401 || status === 403) {
      return { http: 502, code: "nvidia_auth_invalid", message: "NVIDIA API anahtarı geçersiz. build.nvidia.com üzerinden yeni anahtar oluştur ve Railway'de NVIDIA_API_KEY değerini güncelle." };
    }
    if (status === 429) {
      return { http: 429, code: "nvidia_rate_limit", message: "NVIDIA hız limiti aşıldı. Biraz sonra tekrar dene." };
    }
    return { http: status && status >= 400 && status < 600 ? status : 500, code: "ai_error", message: msg || "AI hatası" };
  }

  if (providerName === "groq" || providerName === "ai_gateway") {
    const authHelp = providerName === "groq" ? GROQ_AUTH_HELP : GATEWAY_AUTH_HELP;
    const rateHelp = providerName === "groq" ? GROQ_RATE_HELP : GATEWAY_RATE_HELP;
    if (status === 401 || status === 403 || msg.includes("Invalid API Key") || msg.includes("invalid_api_key")) {
      return { http: 502, code: `${providerName}_auth_invalid`, message: authHelp };
    }
    if (status === 429 || msg.includes("rate_limit")) {
      return { http: 429, code: `${providerName}_rate_limit`, message: rateHelp };
    }
    return { http: status && status >= 400 && status < 600 ? status : 500, code: "ai_error", message: msg || "AI hatası" };
  }

  const nestedErr = err?.error?.error;
  const nestedMsg =
    typeof nestedErr === "object" && nestedErr && typeof nestedErr.message === "string"
      ? nestedErr.message
      : "";
  const haystack = `${msg} ${nestedMsg}`;
  const ANTHROPIC_AUTH_HELP =
    "Anthropic API anahtarı geçersiz veya iptal edilmiş. console.anthropic.com üzerinden yeni anahtar oluştur; yerelde ydt-kelime/.env içinde ANTHROPIC_API_KEY güncelle, Railway/Render’da Variables’a yaz ve sunucuyu yeniden başlat.";
  const ANTHROPIC_BILLING_HELP =
    "Anthropic hesabında kullanılabilir kredi yok veya bakiye yetersiz. console.anthropic.com → Plans & Billing bölümünden kredi satın al veya planı yükselt.";

  const looksLikeAnthropic401 =
    status === 401 ||
    msg.includes('"authentication_error"') ||
    msg.includes("Invalid authentication credentials") ||
    /^401\s+\{/.test(msg.trim());
  if (looksLikeAnthropic401) {
    return { http: 502, code: "anthropic_auth_invalid", message: ANTHROPIC_AUTH_HELP };
  }
  const looksLikeInsufficientCredits =
    haystack.includes("credit balance is too low") ||
    haystack.includes("purchase credits") ||
    (haystack.includes("Plans & Billing") && haystack.includes("Anthropic API"));
  if (looksLikeInsufficientCredits) {
    return { http: 503, code: "anthropic_insufficient_credits", message: ANTHROPIC_BILLING_HELP };
  }
  return { http: 500, code: "ai_error", message: msg || "AI hatası" };
}

function getAiAdminSnapshot() {
  const nvidiaModels = Object.fromEntries(getNvidiaModels().map((m, i) => [nvidiaLegId(i), m]));
  const groqModels = Object.fromEntries(getGroqModels().map((m, i) => [groqLegId(i), m]));
  const geminiModels = Object.fromEntries(GEMINI_PREMIUM_KEYS.map(({ id }) => [id, getGeminiModel()]));
  return metrics.getAiAdminSnapshot({
    ...nvidiaModels,
    ...groqModels,
    ...geminiModels,
    ai_gateway: getGatewayModel(),
    anthropic: String(process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022"),
  });
}

module.exports = {
  createAiRuntime,
  createStandardAiRuntime,
  createPremiumAiRuntime,
  getAiModel,
  formatAiError,
  normalizeAnthropicApiKey,
  getAiAdminSnapshot,
};
