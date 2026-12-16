/**
 * Sesli okuma: cihazdaki İngilizce sesler arasından en doğal olanı seçer,
 * kullanıcının aksan / hız / ses tercihini hatırlar.
 */

export const ACCENTS = [
  { id: "en-US", label: "Amerikan", short: "US" },
  { id: "en-GB", label: "İngiliz", short: "UK" },
  { id: "en-AU", label: "Avustralya", short: "AU" },
];

export const RATES = [
  { id: "slow", label: "Yavaş", value: 0.72 },
  { id: "normal", label: "Normal", value: 0.9 },
  { id: "fast", label: "Hızlı", value: 1.05 },
];

const PREFS_KEY = "wb_voice";
const DEFAULT_PREFS = { accent: "en-US", rate: "normal", voiceURI: null };

const normLang = (lang) => String(lang || "").replace("_", "-").toLowerCase();

/** Sesin doğallık puanı: aksan uyumu + sinirsel/çevrimiçi ses ipuçları. */
export function voiceScore(voice, accent) {
  if (!voice) return -Infinity;
  const lang = normLang(voice.lang);
  const want = normLang(accent);
  const name = String(voice.name || "");
  let s = 0;
  if (lang === want) s += 100;
  else if (lang.startsWith("en")) s += 10;
  else return -Infinity;
  if (/natural|neural/i.test(name)) s += 60;
  if (/premium|enhanced|siri/i.test(name)) s += 45;
  if (/^google\b/i.test(name)) s += 35;
  if (/online/i.test(name)) s += 10;
  if (voice.localService === false) s += 5;
  if (/espeak|compact|robot/i.test(name)) s -= 40;
  return s;
}

/** Bir aksana ait sesler, en doğal olandan başlayarak. */
export function voicesForAccent(voices, accent) {
  const want = normLang(accent);
  return (voices || [])
    .filter((v) => normLang(v.lang) === want)
    .sort((a, b) => voiceScore(b, accent) - voiceScore(a, accent));
}

/** Kullanılacak ses: kayıtlı ses (aksan uyuyorsa) → aksanın en iyi sesi → en iyi İngilizce ses. */
export function pickVoice(voices, prefs) {
  const { accent, voiceURI } = normalizePrefs(prefs);
  const list = voices || [];
  if (voiceURI) {
    const saved = list.find((v) => v.voiceURI === voiceURI && normLang(v.lang) === normLang(accent));
    if (saved) return saved;
  }
  const best = voicesForAccent(list, accent)[0];
  if (best) return best;
  const english = list.filter((v) => normLang(v.lang).startsWith("en"));
  english.sort((a, b) => voiceScore(b, accent) - voiceScore(a, accent));
  return english[0] || null;
}

export function normalizePrefs(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    accent: ACCENTS.some((a) => a.id === p.accent) ? p.accent : DEFAULT_PREFS.accent,
    rate: RATES.some((r) => r.id === p.rate) ? p.rate : DEFAULT_PREFS.rate,
    voiceURI: typeof p.voiceURI === "string" && p.voiceURI ? p.voiceURI : null,
  };
}

export function readVoicePrefs() {
  try {
    return normalizePrefs(JSON.parse(localStorage.getItem(PREFS_KEY) || "null"));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

const listeners = new Set();

export function saveVoicePrefs(next) {
  const prefs = normalizePrefs(next);
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* gizli sekme: yalnızca bu oturumda */
  }
  listeners.forEach((fn) => fn(prefs));
  return prefs;
}

export function onVoicePrefsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Cihazdaki sesler; bazı tarayıcılar listeyi geç doldurur. */
export function getVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices() || [];
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

/** Metni seçili aksan ve hızla okur. */
export function speak(text, override) {
  if (!text || !canSpeak()) return;
  const prefs = normalizePrefs({ ...readVoicePrefs(), ...(override || {}) });
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new window.SpeechSynthesisUtterance(String(text));
  const voice = pickVoice(getVoices(), prefs);
  if (voice) u.voice = voice;
  u.lang = voice?.lang?.replace("_", "-") || prefs.accent;
  u.rate = (RATES.find((r) => r.id === prefs.rate) || RATES[1]).value;
  u.pitch = 1;
  // Chrome: sesler ilk çağrıda henüz yüklenmemiş olabilir; bir kez daha dene
  if (!voice && synth.getVoices().length === 0) {
    let done = false;
    const retry = () => {
      if (done) return;
      done = true;
      synth.removeEventListener?.("voiceschanged", retry);
      if (synth.getVoices().length) speak(text, override);
      else synth.speak(u); // ses listesi hiç gelmezse varsayılan sesle oku
    };
    synth.addEventListener?.("voiceschanged", retry);
    setTimeout(retry, 400);
    return;
  }
  synth.speak(u);
}
