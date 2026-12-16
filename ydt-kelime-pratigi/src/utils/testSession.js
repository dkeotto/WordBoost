// Test ekranının saf yardımcıları (tarayıcıdan bağımsız, test edilebilir).

/** Fisher–Yates karıştırma; yeni dizi döner. */
export function shuffle(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Test kaynağına göre kelime havuzu.
 * source: "all" | "ydt" | "A" | "B" | "C" (seviye grubu) | "wrong" (yanlışlarım)
 */
export function testPool(words, wrongWords, source) {
  const list = Array.isArray(words) ? words : [];
  if (source === "wrong") return Array.isArray(wrongWords) ? wrongWords.filter((w) => w && w.term) : [];
  if (source === "ydt") return list.filter((w) => w.ydt === true);
  if (source === "A" || source === "B" || source === "C") {
    return list.filter((w) => typeof w.level === "string" && w.level.startsWith(source));
  }
  return list;
}

/** Sonuç özeti: toplam, doğru, yanlış, yüzde ve en uzun doğru serisi. */
export function testSummary(results) {
  const list = Array.isArray(results) ? results : [];
  let correct = 0;
  let run = 0;
  let bestStreak = 0;
  for (const r of list) {
    if (r.correct) {
      correct += 1;
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }
  const total = list.length;
  return {
    total,
    correct,
    wrong: total - correct,
    percent: total ? Math.round((correct / total) * 100) : 0,
    bestStreak,
  };
}
