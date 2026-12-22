/**
 * Biliyorum / Bilmiyorum sonrası gösterilen kısa geri bildirim.
 * Ton: sakin ve cesaretlendirici; emoji yok, "yanlış" demek yok.
 */

export const COMBO_MILESTONES = [5, 10, 20, 30, 50, 100];

const KNOWN_TITLES = ["Biliyorsun", "Doğru", "Sağlam", "Kalıcı oluyor", "Aynen böyle", "Tam isabet"];
const UNKNOWN_DETAILS = [
  "Yanlışlarım listesinde seni bekliyor",
  "Birkaç tekrarla yerine oturacak",
  "Yeni bir kelime öğrendin",
  "Tekrar ettikçe kalıcı olur",
];

const pick = (list, seed) => list[Math.abs(Math.floor(seed ?? Math.random() * 1e6)) % list.length];

/**
 * @param {{known: boolean, combo: number, todayCount: number, goal: number, seed?: number, repeat?: boolean}} p
 *   combo: bu cevap dahil üst üste doğru sayısı; todayCount: bu cevap dahil bugün çalışılan kelime
 * @returns {{tone: 'known'|'unknown'|'combo'|'goal', title: string, detail: string, milestone: boolean}}
 */
export function feedbackFor({ known, combo = 0, todayCount = 0, goal = 0, seed, repeat = false }) {
  if (repeat) {
    return {
      tone: known ? "known" : "unknown",
      title: known ? "Tekrar edildi" : "Tekrar listende kalıyor",
      detail: "Bu kelimenin bugünkü puanı daha önce sayıldı",
      milestone: false,
    };
  }
  if (goal > 0 && todayCount === goal) {
    return {
      tone: "goal",
      title: "Günlük hedef tamam",
      detail: `Bugün ${goal} kelime çalıştın. Yarın da gel, serin büyüsün.`,
      milestone: true,
    };
  }
  if (known && COMBO_MILESTONES.includes(combo)) {
    return {
      tone: "combo",
      title: `${combo} doğru üst üste`,
      detail: combo >= 20 ? "Bu kelimeler artık senin." : "Harika bir ritim yakaladın.",
      milestone: true,
    };
  }
  if (known) {
    return {
      tone: "known",
      title: pick(KNOWN_TITLES, seed),
      detail: combo >= 2 ? `${combo} doğru üst üste` : "+1 bilinen kelime",
      milestone: false,
    };
  }
  return { tone: "unknown", title: "Tekrar listesine eklendi", detail: pick(UNKNOWN_DETAILS, seed), milestone: false };
}

export const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Çalışma geçmişinde bugüne (yerel saat) ait kayıt sayısı. */
export function countToday(history, now = new Date()) {
  const today = dayKey(now);
  let n = 0;
  for (const item of history || []) {
    if (!item?.date) continue;
    const d = new Date(item.date);
    if (!Number.isNaN(d.getTime()) && dayKey(d) === today) n += 1;
  }
  return n;
}
