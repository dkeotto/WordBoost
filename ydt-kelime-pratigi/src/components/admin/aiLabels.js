/** Admin "Sistem ve AI" sekmesindeki sağlayıcı ve çalışma modu adları. */

function nvidiaIndex(id) {
  const s = String(id || "");
  if (s === "nvidia") return 1;
  const m = /^nvidia_(\d+)$/.exec(s);
  return m ? Number(m[1]) : 0;
}

export function aiLegLabel(id) {
  const n = nvidiaIndex(id);
  if (n) return `NVIDIA · ${n}. model`;
  if (id === "groq") return "Groq (Llama)";
  if (id === "ai_gateway") return "AI Gateway (Vercel)";
  if (id === "anthropic") return "Anthropic Claude";
  if (id === "gemini_pro") return "Gemini 1.5 Pro";
  if (id === "gemini_flash_1") return "Gemini 2.0 Flash (Key 1)";
  if (id === "gemini_flash_3") return "Gemini 2.0 Flash (Key 3)";
  return String(id || "—");
}

export function aiRuntimeLabel(name, legs) {
  const ids = (Array.isArray(legs) ? legs : []).map((l) => l?.id);
  const nvidiaCount = ids.filter((id) => nvidiaIndex(id)).length;
  if (nvidiaCount && nvidiaIndex(ids[0])) {
    if (ids.length === 1) return "Yalnız NVIDIA";
    const base = `NVIDIA öncelikli — ${nvidiaCount} model sırayla`;
    return ids.length > nvidiaCount ? `${base}, sonra diğer sağlayıcılar` : base;
  }
  if (name === "failover") return "Otomatik yedekleme (Groq ↔ Gateway)";
  if (name === "multi_failover") return "Genişleştirilmiş çoklu yedekleme (Groq + Gateway + Gemini Flash)";
  if (name === "premium_gemini_pro") return "Premium — Gemini 1.5 Pro öncelikli";
  if (name === "groq") return "Yalnız Groq";
  if (name === "ai_gateway") return "Yalnız AI Gateway";
  if (name === "anthropic") return "Anthropic Claude";
  return name || "—";
}
