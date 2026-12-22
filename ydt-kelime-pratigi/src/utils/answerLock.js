/**
 * Bir kelime günde bir kez cevaplanır ve bir kez puan yazar. Asıl denetim sunucudadır;
 * buradaki kurallar tuşları kilitler ve misafirin sayacını doğru tutar.
 */
import { dayKey } from "./answerFeedback.js";

export const termKey = (term) => String(term || "").trim().toLowerCase();

/** Bugün verilen cevaplar: kelime → { known, at } (geçmiş en yeniden eskiye sıralıdır). */
export function answersToday(history, now = new Date()) {
  const today = dayKey(now);
  const map = new Map();
  for (const item of history || []) {
    if (!item?.term || !item.date) continue;
    const d = new Date(item.date);
    if (Number.isNaN(d.getTime()) || dayKey(d) !== today) continue;
    const key = termKey(item.term);
    if (!map.has(key)) map.set(key, { known: Boolean(item.known), at: d.getTime() });
  }
  return map;
}

/**
 * Kelime kilitliyse verilen cevabı döner. since: destenin ya da odanın başladığı an;
 * tekrar destesinde daha önce cevaplanan kelime bir kez daha çalışılabilir.
 */
export function lockedAnswer(answers, term, since = 0) {
  const a = answers.get(termKey(term));
  return a && a.at >= since ? a : null;
}

/** Cevabı geçmişe ekler; aynı kelimenin bugünkü eski kaydının yerine geçer (günlük hedef şişmez). */
export function addToHistory(history, term, known, now = new Date()) {
  const today = dayKey(now);
  const key = termKey(term);
  const rest = (history || []).filter((h) => !(h?.date && termKey(h.term) === key && dayKey(new Date(h.date)) === today));
  return [{ term, known, date: now.toISOString() }, ...rest].slice(0, 1500);
}

/** Bulunulan karttan sonraki ilk cevaplanmamış kelimenin sırası; yoksa -1. */
export function nextOpenIndex(deck, index, answers, since = 0) {
  const current = termKey(deck[index]?.term);
  for (let i = index + 1; i < deck.length; i += 1) {
    if (termKey(deck[i].term) !== current && !lockedAnswer(answers, deck[i].term, since)) return i;
  }
  return -1;
}

const GUEST_KEY = "ydt_scored_items";

/** Misafir için: bu oyun sorusu bugün ilk kez mi cevaplanıyor? */
export function claimGuestItem(type, item, storage = window.localStorage, now = new Date()) {
  const day = dayKey(now);
  const key = `${type}:${termKey(item)}`;
  try {
    const saved = JSON.parse(storage.getItem(GUEST_KEY) || "null");
    const keys = saved?.day === day && Array.isArray(saved.keys) ? saved.keys : [];
    if (keys.includes(key)) return false;
    storage.setItem(GUEST_KEY, JSON.stringify({ day, keys: [...keys, key] }));
  } catch { /* depolama kapalıysa yalnızca bu cihazdaki sayaç etkilenir */ }
  return true;
}
