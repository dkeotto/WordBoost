const {
  createStandardAiRuntime,
  createPremiumAiRuntime,
  getAiModel,
  normalizeAnthropicApiKey,
} = require("./createAiProvider");

const { provider: aiProvider, name: aiProviderName } = createStandardAiRuntime();
const { provider: aiProviderPremium, name: aiProviderPremiumName } = createPremiumAiRuntime();

if (!process.env.RAILWAY_PUBLIC_DOMAIN && !process.env.RENDER_EXTERNAL_URL) {
  const ak = normalizeAnthropicApiKey(process.env.ANTHROPIC_API_KEY);
  const gk = String(process.env.GROQ_API_KEY || "").trim();
  const gw = String(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_AI_GATEWAY_API_KEY || "").trim();
  if (aiProviderName === "failover") {
    console.log(
      `[AI] provider=failover (Groq ↔ AI Gateway) primary=${process.env.AI_FAILOVER_PRIMARY || "groq"} ` +
        `groq_model=${getAiModel("groq")} gateway_model=${getAiModel("ai_gateway")} ` +
        `(GROQ ${gk.length} kar., gateway ${gw.length} kar.)`
    );
  } else {
    console.log(
      `[AI] provider=${aiProviderName} model=${getAiModel(aiProviderName)}` +
        (aiProviderName === "groq"
          ? gk
            ? ` (GROQ_API_KEY ${gk.length} karakter)`
            : " UYARI: GROQ_API_KEY boş"
          : aiProviderName === "ai_gateway"
            ? gw
              ? ` (AI_GATEWAY_API_KEY ${gw.length} karakter)`
              : " UYARI: AI_GATEWAY_API_KEY boş"
            : ak
              ? ` (ANTHROPIC_API_KEY ${ak.length} karakter)`
              : " UYARI: ANTHROPIC_API_KEY boş")
    );
  }
}

module.exports = {
  aiProvider,
  aiProviderName,
  aiProviderPremium,
  aiProviderPremiumName,
  getAiModel,
};
