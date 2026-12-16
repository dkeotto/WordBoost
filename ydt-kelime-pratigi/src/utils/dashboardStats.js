// İlerleme paneli ve profil için tüm hesaplar. Yalnızca gerçek çalışma geçmişinden.
// practiceHistory en yeni kayıt başta olacak şekilde tutulur ({ term, known, date }).

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

const DAY_MS = 86400000;
const SHORT_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export const XP_LEVELS = [
  { min: 0, label: "Başlangıç" },
  { min: 300, label: "Öğrenci" },
  { min: 800, label: "Kaşif" },
  { min: 1800, label: "Usta" },
  { min: 4000, label: "Uzman" },
  { min: 8000, label: "Efsane" },
];

export const HOUR_BUCKETS = [
  { id: "morning", label: "Sabah", range: "06–12", from: 6, to: 12 },
  { id: "afternoon", label: "Öğleden sonra", range: "12–18", from: 12, to: 18 },
  { id: "evening", label: "Akşam", range: "18–24", from: 18, to: 24 },
  { id: "night", label: "Gece", range: "00–06", from: 0, to: 6 },
];

export function dayKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** Geçerli tarihli kayıtlar, en yeni başta. */
function cleanHistory(history) {
  const out = [];
  for (const item of Array.isArray(history) ? history : []) {
    if (!item || typeof item.term !== "string" || !item.date) continue;
    const d = new Date(item.date);
    if (Number.isNaN(d.getTime())) continue;
    out.push({ term: item.term, known: Boolean(item.known), at: d });
  }
  out.sort((a, b) => b.at - a.at);
  return out;
}

export function xpInfo(xp) {
  let idx = 0;
  XP_LEVELS.forEach((l, i) => { if (xp >= l.min) idx = i; });
  const lvl = XP_LEVELS[idx];
  const next = XP_LEVELS[idx + 1] || null;
  return {
    label: lvl.label,
    index: idx,
    xp,
    nextLabel: next?.label || null,
    nextMin: next?.min ?? null,
    toNext: next ? next.min - xp : 0,
    pct: next ? Math.min(100, Math.round(((xp - lvl.min) / (next.min - lvl.min)) * 100)) : 100,
  };
}

function streaks(daySet, today) {
  const countBack = (from) => {
    let c = 0;
    let d = from;
    while (daySet.has(dayKey(d))) { c += 1; d = addDays(d, -1); }
    return c;
  };
  const current = daySet.has(dayKey(today)) ? countBack(today) : countBack(addDays(today, -1));
  const sorted = [...daySet].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of sorted) {
    const t = new Date(`${key}T00:00:00`);
    run = prev && Math.round((t - prev) / DAY_MS) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return { current, best: Math.max(best, current) };
}

/**
 * @param {object} p
 * @param {Array} p.history   practiceHistory
 * @param {Array} p.words     kelime listesi ({ term, meaning, level, ydt })
 * @param {number} p.goal     günlük hedef
 * @param {object} p.moduleStats
 * @param {Date} [p.now]
 */
export function dashboardStats({ history, words = [], goal = 20, moduleStats = {}, now = new Date() }) {
  const items = cleanHistory(history);
  const today = startOfDay(now);
  const wordMap = new Map();
  for (const w of words) if (w?.term && !wordMap.has(w.term)) wordMap.set(w.term, w);

  // Gün gün sayılar
  const byDay = new Map();
  for (const it of items) {
    const k = dayKey(it.at);
    const e = byDay.get(k) || { studied: 0, known: 0 };
    e.studied += 1;
    if (it.known) e.known += 1;
    byDay.set(k, e);
  }
  const dayOf = (d) => byDay.get(dayKey(d)) || { studied: 0, known: 0 };

  // Her kelimenin son durumu (en yeni cevap)
  const latest = new Map();
  const misses = new Map();
  for (const it of items) {
    if (!latest.has(it.term)) latest.set(it.term, it);
    if (!it.known) misses.set(it.term, (misses.get(it.term) || 0) + 1);
  }
  const masteredTerms = [...latest.values()].filter((it) => it.known).map((it) => it.term);

  // Bugün ve hedef
  const t = dayOf(today);
  const safeGoal = Number.isFinite(goal) && goal > 0 ? goal : 20;
  const todayStats = { ...t, goal: safeGoal, pct: Math.min(100, pct(t.studied, safeGoal)), left: Math.max(0, safeGoal - t.studied) };

  // Bu hafta / geçen hafta (son 7 gün ve önceki 7 gün)
  const range = (fromDaysAgo, toDaysAgo) => {
    let studied = 0;
    let known = 0;
    for (let i = fromDaysAgo; i <= toDaysAgo; i += 1) {
      const e = dayOf(addDays(today, -i));
      studied += e.studied;
      known += e.known;
    }
    return { studied, known, accuracy: pct(known, studied) };
  };
  const week = range(0, 6);
  const prevWeek = range(7, 13);

  // Grafik: son 30 gün
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(today, i - 29);
    const e = dayOf(d);
    return {
      key: dayKey(d),
      label: SHORT_DAYS[d.getDay()],
      dateLabel: `${d.getDate()} ${MONTHS[d.getMonth()]}`,
      studied: e.studied,
      known: e.known,
      isToday: i === 29,
    };
  });

  // Isı haritası: son 26 hafta, sütunlar Pazartesi'den başlar
  const WEEKS = 26;
  const dow = (today.getDay() + 6) % 7; // Pzt=0
  const start = addDays(today, -(WEEKS - 1) * 7 - dow);
  const heatmap = [];
  let heatMax = 0;
  for (let w = 0; w < WEEKS; w += 1) {
    const col = [];
    for (let r = 0; r < 7; r += 1) {
      const d = addDays(start, w * 7 + r);
      const future = d > today;
      const e = future ? { studied: 0, known: 0 } : dayOf(d);
      heatMax = Math.max(heatMax, e.studied);
      col.push({ key: dayKey(d), studied: e.studied, known: e.known, future, label: `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`, month: d.getMonth(), date: d.getDate() });
    }
    heatmap.push(col);
  }
  // Ay adı, o ayın ilk haftasının sütununa yazılır
  const heatMonths = heatmap.map((col, i) => (i > 0 && col[0].month !== heatmap[i - 1][0].month ? MONTHS[col[0].month] : ""));

  const daySet = new Set(byDay.keys());
  const streak = streaks(daySet, today);

  let bestDay = null;
  for (const [k, e] of byDay) if (!bestDay || e.studied > bestDay.studied) bestDay = { key: k, studied: e.studied };
  if (bestDay) {
    const d = new Date(`${bestDay.key}T00:00:00`);
    bestDay.label = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  // Seviyelere göre kapsama (öğrenilen / o seviyedeki toplam kelime)
  const levelTotals = Object.fromEntries(CEFR_LEVELS.map((l) => [l, 0]));
  let ydtTotal = 0;
  for (const w of wordMap.values()) {
    if (Object.hasOwn(levelTotals, w.level)) levelTotals[w.level] += 1;
    if (w.ydt) ydtTotal += 1;
  }
  const levelMastered = Object.fromEntries(CEFR_LEVELS.map((l) => [l, 0]));
  let ydtMastered = 0;
  for (const term of masteredTerms) {
    const w = wordMap.get(term);
    if (!w) continue;
    if (Object.hasOwn(levelMastered, w.level)) levelMastered[w.level] += 1;
    if (w.ydt) ydtMastered += 1;
  }
  const levels = CEFR_LEVELS.map((level) => ({
    level,
    total: levelTotals[level],
    mastered: levelMastered[level],
    pct: pct(levelMastered[level], levelTotals[level]),
  }));

  // Hız ve tahmin: son 14 günde ilk kez "biliyorum" denen kelimeler
  const since = addDays(today, -13);
  const firstKnown = new Map();
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const it = items[i];
    if (it.known && !firstKnown.has(it.term)) firstKnown.set(it.term, it.at);
  }
  let newLast14 = 0;
  for (const at of firstKnown.values()) if (at >= since) newLast14 += 1;
  const perDay = Math.round((newLast14 / 14) * 10) / 10;
  const ydtLeft = Math.max(0, ydtTotal - ydtMastered);
  const pace = {
    newLast14,
    perDay,
    ydtTotal,
    ydtMastered,
    ydtPct: pct(ydtMastered, ydtTotal),
    ydtLeft,
    etaDays: perDay > 0 && ydtLeft > 0 ? Math.ceil(ydtLeft / perDay) : null,
  };

  // Saat dilimleri
  const hours = HOUR_BUCKETS.map((b) => ({ ...b, studied: 0, known: 0 }));
  for (const it of items) {
    const h = it.at.getHours();
    const b = hours.find((x) => h >= x.from && h < x.to);
    b.studied += 1;
    if (it.known) b.known += 1;
  }
  hours.forEach((b) => { b.accuracy = pct(b.known, b.studied); });
  const busiest = hours.reduce((a, b) => (b.studied > a.studied ? b : a), hours[0]);
  const sharpest = hours.filter((b) => b.studied >= 10).sort((a, b) => b.accuracy - a.accuracy)[0] || null;

  // Zorlanılan ve son kelimeler
  const hardest = [...misses.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([term, count]) => {
      const w = wordMap.get(term);
      return { term, count, meaning: w?.meaning || "", level: w?.level || "", nowKnown: latest.get(term)?.known || false };
    });
  const recent = [];
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.term)) continue;
    seen.add(it.term);
    const w = wordMap.get(it.term);
    recent.push({ term: it.term, known: it.known, meaning: w?.meaning || "", level: w?.level || "" });
    if (recent.length === 10) break;
  }

  // Modüller ve XP
  const mod = (m) => {
    const s = m || {};
    const attempted = Number(s.attempted) || 0;
    const correct = Number(s.correct) || 0;
    return { attempted, correct, wrong: Number(s.wrong) || Math.max(0, attempted - correct), bestStreak: Number(s.bestStreak) || 0, accuracy: pct(correct, attempted) };
  };
  const modules = {
    synonyms: mod(moduleStats?.synonyms),
    phrasal: mod(moduleStats?.phrasal),
    speaking: mod(moduleStats?.speaking),
  };
  const totalKnownAnswers = items.filter((it) => it.known).length;
  const xp = totalKnownAnswers * 10 + modules.synonyms.correct * 15 + modules.phrasal.correct * 20 + modules.speaking.correct * 25;

  return {
    hasData: items.length > 0,
    today: todayStats,
    week,
    prevWeek,
    accuracyDelta: prevWeek.studied && week.studied ? week.accuracy - prevWeek.accuracy : null,
    studiedDelta: week.studied - prevWeek.studied,
    days,
    heatmap,
    heatMax,
    heatMonths,
    streak,
    totals: {
      answers: items.length,
      distinct: latest.size,
      mastered: masteredTerms.length,
      activeDays: daySet.size,
      bestDay,
    },
    levels,
    pace,
    hours,
    busiest: busiest.studied ? busiest : null,
    sharpest,
    hardest,
    recent,
    modules,
    xp: xpInfo(xp),
  };
}

/** Isı haritası hücresinin yoğunluk basamağı (0–4). */
export function heatLevel(count, max) {
  if (!count) return 0;
  const m = Math.max(max, 4);
  const r = count / m;
  if (r > 0.75) return 4;
  if (r > 0.5) return 3;
  if (r > 0.25) return 2;
  return 1;
}
