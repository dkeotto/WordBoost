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
  const groq = /^groq(?:_(\d+))?$/.exec(String(id || ""));
  if (groq) return `Groq · ${groq[1] || 1}. model`;
  if (id === "ai_gateway") return "AI Gateway (Vercel)";
  if (id === "anthropic") return "Anthropic Claude";
  if (id === "gemini_pro") return "Gemini (Key 2)";
  if (id === "gemini_flash_1") return "Gemini (Key 1)";
  if (id === "gemini_flash_3") return "Gemini (Key 3)";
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
  if (ids[0] === "groq" && ids.length > 1) return "Groq öncelikli, yavaş kalırsa ya da limiti dolarsa diğer sağlayıcılar";
  if (name === "failover") return "Otomatik yedekleme (Groq ↔ Gateway)";
  if (name === "multi_failover") return "Genişleştirilmiş çoklu yedekleme (Gemini + Gateway)";
  if (name === "premium_gemini_pro") return "Premium — Gemini öncelikli";
  if (name === "groq") return "Yalnız Groq";
  if (name === "ai_gateway") return "Yalnız AI Gateway";
  if (name === "anthropic") return "Anthropic Claude";
  return name || "—";
}
