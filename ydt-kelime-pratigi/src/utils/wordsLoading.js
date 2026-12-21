/**
 * Kelime listesinin yüklenmesi: boş liste "0 kelime" diye gösterilmez ve
 * önbelleğe yazılmaz. Veritabanı yeniden başlarken sunucu 503 döner; uygulama
 * artan aralıklarla yeniden dener.
 */

export const WORDS_CACHE_KEY = "ydt_words_cache_v3";
export const WORDS_CACHE_MAX_AGE_MS = 12 * 3600_000;

export function isUsableWordList(data) {
  return Array.isArray(data) && data.length > 0;
}

/** Önbellekteki listeyi döndürür; boşsa, bozuksa ya da (allowStale yoksa) eskimişse null. */
export function readWordsCache(raw, now, { allowStale = false } = {}) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!isUsableWordList(parsed?.words)) return null;
    const fresh = Number.isFinite(parsed.ts) && now - parsed.ts < WORDS_CACHE_MAX_AGE_MS;
    return fresh || allowStale ? parsed.words : null;
  } catch {
    return null;
  }
}

/** 2 sn, 4 sn, 8 sn… en çok 30 sn. */
export function retryDelayMs(attempt) {
  return Math.min(30000, 2000 * 2 ** Math.max(0, attempt));
}
