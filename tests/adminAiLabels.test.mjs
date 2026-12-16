import { test } from "node:test";
import assert from "node:assert/strict";
import { aiLegLabel, aiRuntimeLabel } from "../ydt-kelime-pratigi/src/components/admin/aiLabels.js";

test("NVIDIA öndeyse çalışma modu NVIDIA öncelikli yazar", () => {
  const legs = [{ id: "nvidia" }, { id: "nvidia_2" }, { id: "nvidia_3" }, { id: "gemini_pro" }, { id: "groq" }];
  assert.equal(aiRuntimeLabel("premium_gemini_pro", legs), "NVIDIA öncelikli — 3 model sırayla, sonra diğer sağlayıcılar");
  assert.equal(aiRuntimeLabel("multi_failover", legs.slice(0, 3)), "NVIDIA öncelikli — 3 model sırayla");
  assert.equal(aiRuntimeLabel("nvidia", [{ id: "nvidia" }]), "Yalnız NVIDIA");
});

test("NVIDIA yokken eski etiketler aynen kalır", () => {
  assert.equal(aiRuntimeLabel("premium_gemini_pro", [{ id: "gemini_pro" }, { id: "groq" }]), "Premium — Gemini 1.5 Pro öncelikli");
  assert.equal(aiRuntimeLabel("groq", []), "Yalnız Groq");
});

test("NVIDIA kartları sıra numarasıyla adlandırılır", () => {
  assert.equal(aiLegLabel("nvidia"), "NVIDIA · 1. model");
  assert.equal(aiLegLabel("nvidia_3"), "NVIDIA · 3. model");
  assert.equal(aiLegLabel("groq"), "Groq (Llama)");
});
