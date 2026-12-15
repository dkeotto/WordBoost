// Ana ekran kartlarının ortak hesapları (günlük hedef, haftalık seri).

export const DAILY_GOAL_KEY = "wb_daily_goal";

export function readDailyGoal() {
  try {
    const n = parseInt(localStorage.getItem(DAILY_GOAL_KEY) || "20", 10);
    return Number.isFinite(n) && n > 0 ? n : 20;
  } catch {
    return 20;
  }
}

/** Yerel saatle "YYYY-MM-DD" (Panel ekranıyla aynı gün hesabı). */
export function localDayKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const SHORT_DAYS = ["Pz", "Pt", "Sa", "Ça", "Pe", "Cu", "Ct"];

/** Son 7 günün çalışma sayıları (bugün en sonda). */
export function lastSevenDays(practiceHistory, now = new Date()) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - i));
    return { key: localDayKey(d), label: SHORT_DAYS[d.getDay()], studied: 0, known: 0 };
  });
  const map = new Map(days.map((d) => [d.key, d]));
  for (const item of practiceHistory || []) {
    if (!item?.date) continue;
    const d = new Date(item.date);
    if (Number.isNaN(d.getTime())) continue;
    const entry = map.get(localDayKey(d));
    if (!entry) continue;
    entry.studied += 1;
    if (item.known) entry.known += 1;
  }
  return days;
}
