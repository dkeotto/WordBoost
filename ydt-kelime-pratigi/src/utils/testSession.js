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

/**
 * Test sonu başlığı. "Yarı" eşiği yuvarlanmış yüzdeye değil, doğru ve toplam
 * sayılarına bakar: 1/2 tam yarıdır (yarıdan fazla değil), 99/199 ekranda %50
 * görünse de yarının altındadır.
 */
export function resultLine({ correct = 0, total = 0, percent = 0 } = {}) {
  if (percent >= 90) return { title: "Harika iş", text: "Bu kelimeler artık senin. Bir üst seviyeyi denemeye hazırsın." };
  if (percent >= 70) return { title: "Çok iyi gidiyorsun", text: "Birkaç kelimeyi tekrar edersen tam puan çok yakın." };
  if (total > 0 && correct * 2 > total) {
    return { title: "Yarıdan fazlası tamam", text: "Yanlışları bir kez daha geç, farkı hemen göreceksin." };
  }
  if (total > 0 && correct * 2 === total) {
    return { title: "Yarısı tamam", text: "Yanlışları bir kez daha geçersen yarıyı rahatça aşarsın." };
  }
  return { title: "İyi bir başlangıç", text: "Her test neyi tekrar edeceğini gösterir. Yanlışlarla kısa bir tur yapalım." };
}
