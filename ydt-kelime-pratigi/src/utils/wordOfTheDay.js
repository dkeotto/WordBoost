// Günün Kelimesi: tarihe göre havuzdan kelime seçer. Gün değişimi İstanbul saatine göredir,
// böylece sunucu, tarayıcı ve önceden üretilen sayfalar aynı kelimeyi gösterir.
import part1 from "../data/wordOfTheDay/part1.js";
import part2 from "../data/wordOfTheDay/part2.js";
import part3 from "../data/wordOfTheDay/part3.js";

export const WOTD_ENTRIES = [...part1, ...part2, ...part3];
export const WOTD_START = "2026-12-16";

const DAY_MS = 86400000;
const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function istanbulDateKey(date = new Date()) {
  return dateFmt.format(date);
}

function keyToDays(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

function daysToKey(days) {
  return new Date(days * DAY_MS).toISOString().slice(0, 10);
}

const START_DAYS = keyToDays(WOTD_START);

function indexForKey(key) {
  const n = WOTD_ENTRIES.length;
  return (((keyToDays(key) - START_DAYS) % n) + n) % n;
}

export function wotdSlug(term) {
  return String(term || "").trim().toLowerCase().replace(/\s+/g, "-");
}

export function entryForDate(key) {
  return WOTD_ENTRIES[indexForKey(key)];
}

export function wordOfTheDay(date = new Date()) {
  return entryForDate(istanbulDateKey(date));
}

const bySlug = new Map(WOTD_ENTRIES.map((e) => [wotdSlug(e.term), e]));

export function entryBySlug(slug) {
  return bySlug.get(wotdSlug(slug)) || null;
}

/** Bugünden önceki günler (en yeni önce), başlangıç tarihinden geriye gitmez. */
export function pastEntries(todayKey, count = 14) {
  const today = keyToDays(todayKey);
  const out = [];
  for (let d = today - 1; d >= START_DAYS && out.length < count; d -= 1) {
    const date = daysToKey(d);
    out.push({ date, entry: entryForDate(date) });
  }
  return out;
}

/** Kelimenin bugün dahil en son göründüğü gün; henüz hiç görünmediyse null. */
export function lastAppearance(term, todayKey) {
  const idx = WOTD_ENTRIES.findIndex((e) => wotdSlug(e.term) === wotdSlug(term));
  if (idx < 0) return null;
  const today = keyToDays(todayKey);
  if (today < START_DAYS) return null;
  const n = WOTD_ENTRIES.length;
  const back = (((today - START_DAYS - idx) % n) + n) % n;
  const d = today - back;
  return d >= START_DAYS ? daysToKey(d) : null;
}

/** Bugüne kadar en az bir kez gösterilmiş kelimeler (site haritası ve arşiv için). */
export function publishedEntries(todayKey) {
  const shown = keyToDays(todayKey) - START_DAYS + 1;
  if (shown <= 0) return [];
  return WOTD_ENTRIES.slice(0, Math.min(shown, WOTD_ENTRIES.length));
}

const TR_MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const TR_DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

/** "16 Aralık 2026, Çarşamba" */
export function formatTrDate(key, { weekday = true, year = true } = {}) {
  const [y, m, d] = key.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  let s = `${d} ${TR_MONTHS[m - 1]}`;
  if (year) s += ` ${y}`;
  if (weekday) s += `, ${TR_DAYS[wd]}`;
  return s;
}
