// Favoriler: kelimeler nesne olarak ({term, meaning, ...}), eş anlamlı ve
// phrasal soruları "soru__cevap__seviye" anahtarı (metin) olarak saklanır.

/** Bir favori öğesinin kimliği: kelimede terim, anahtarlarda kendisi. */
export function favKey(item) {
  if (typeof item === "string") return item || null;
  if (item && typeof item.term === "string" && item.term) return item.term;
  return null;
}

export function isFavorite(list, item) {
  const key = favKey(item);
  if (!key || !Array.isArray(list)) return false;
  return list.some((x) => favKey(x) === key);
}

/** Öğeyi listede yoksa ekler, varsa çıkarır. Girdi değiştirilmez. */
export function toggleFavoriteIn(bundle, type, item) {
  const key = favKey(item);
  if (!key) return bundle;
  const list = Array.isArray(bundle?.[type]) ? bundle[type] : [];
  const exists = list.some((x) => favKey(x) === key);
  const next = exists ? list.filter((x) => favKey(x) !== key) : [...list, item];
  return { ...bundle, [type]: next };
}
