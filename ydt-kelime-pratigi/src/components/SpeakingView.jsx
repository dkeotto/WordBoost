import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pickVoice, readVoicePrefs } from "../utils/speech";
import Icon from "./Icon";
import { SecHeader, Chips } from "./sections/SecParts";
import { LEVEL_OPTIONS } from "./sections/secUtils";
import "./sections/sections.css";
import "./sections/screens.css";
import { CURATED_SYNONYMS } from "../data/curatedSynonyms.js";
import { CURATED_PHRASAL_VERBS } from "../data/curatedPhrasalVerbs.js";

// ── localStorage-based favorites ───────────────────────────────────────────
const STORAGE_KEY = "sp_favorites_v1";
function loadFavs() {
  try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY)) || []); }
  catch (_) { return new Set(); }
}
function saveFavs(set) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...set])); } catch (_) { /**/ }
}

// ── constants ──────────────────────────────────────────────────────────────
const MODES  = [
  { id: "words",    label: "Kelimeler",     icon: "book" },
  { id: "synonyms", label: "Eş anlamlılar", icon: "repeat" },
  { id: "phrasal",  label: "Phrasal verb",  icon: "puzzle" },
];
const SPEAK_LEVELS = LEVEL_OPTIONS.filter((o) => o.value !== "YDT");

// ── sentence templates (universal — work for any POS) ──────────────────────
const SENTENCE_TEMPLATES = [
  (w) => `She used the word "${w}" correctly in her essay.`,
  (w) => `The teacher asked: "Can you say the word ${w} out loud?"`,
  (w) => `He demonstrated how to use "${w}" in everyday speech.`,
  (w) => `Learning to pronounce "${w}" takes time and practice.`,
  (w) => `She confidently said "${w}" in front of the whole class.`,
  (w) => `The student smiled when she heard "${w}" for the first time.`,
  (w) => `He repeated "${w}" several times until it sounded natural.`,
  (w) => `Understanding "${w}" is an important step for English fluency.`,
];

function generateSentence(targetWord, existingExample) {
  // Prefer curated example if it looks like a real sentence (>15 chars, contains target)
  const ex = String(existingExample || "").trim();
  if (ex.length > 15) return ex;
  // Deterministic template selection based on word hash
  let hash = 0;
  for (let i = 0; i < targetWord.length; i++) hash = (hash * 31 + targetWord.charCodeAt(i)) >>> 0;
  return SENTENCE_TEMPLATES[hash % SENTENCE_TEMPLATES.length](targetWord);
}

// ── helpers ────────────────────────────────────────────────────────────────
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
  return dp[m][n];
}

function similarity(a, b) {
  const na = normalize(a), nb = normalize(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  return 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
}

const WORD_PASS  = 0.72;   // threshold for single word match
const SENT_PASS  = 0.55;   // content-word match ratio for sentence

/** Sentence matching: check if ≥55% of content words from target appear in spoken */
function sentenceMatch(spoken, sentence) {
  const spNorm   = normalize(spoken);
  const sentNorm = normalize(sentence);
  // Full similarity check first
  if (similarity(spoken, sentence) >= 0.62) return true;
  // Content word coverage
  const contentWords = sentNorm.split(" ").filter((w) => w.length > 3);
  if (contentWords.length === 0) return similarity(spoken, sentence) >= 0.50;
  const matched = contentWords.filter((w) => spNorm.includes(w)).length;
  return matched / contentWords.length >= SENT_PASS;
}

// ── TTS ────────────────────────────────────────────────────────────────────
function speakTextWithVoice(text, voiceURI, rate = 0.82) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  const all = window.speechSynthesis.getVoices() || [];
  // Elle seçilmiş ses yoksa kullanıcının telaffuz tercihine göre en doğal ses
  const v = (voiceURI && all.find((x) => x.voiceURI === voiceURI)) || pickVoice(all, readVoicePrefs());
  if (v) u.voice = v;
  u.lang = v?.lang?.replace("_", "-") || "en-US";
  window.speechSynthesis.speak(u);
}

// ── SpeechRecognition detection ────────────────────────────────────────────
const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

// ── build question pools ───────────────────────────────────────────────────
function buildWordsPool(words) {
  if (!Array.isArray(words) || words.length === 0) return [];
  return words
    .filter((w) => w && w.term)
    .map((w) => ({
      mode: "words",
      level: w.level || "B1",
      target: w.term,
      display: w.term,
      hint: w.meaning || "",
      example: w.example || "",
      phrase: w.hint || "",
      // keep full word obj for favorites
      _word: w,
    }));
}

function buildSynonymsPool() {
  return CURATED_SYNONYMS.map((q) => ({
    mode: "synonyms",
    level: q.level || "B1",
    target: q.correct,
    display: q.question,
    hint: `Synonym of "${q.question}"`,
    example: q.example || "",
    phrase: q.correct,
    _favKey: `${q.question}__${q.correct}__${q.level || "B1"}`,
  }));
}

function buildPhrasalPool() {
  return CURATED_PHRASAL_VERBS.map((q) => ({
    mode: "phrasal",
    level: q.level || "B1",
    target: q.correct,
    display: q.base,
    // meaning field doesn't exist in data → build a descriptive fallback
    hint: q.meaning || `"${q.correct}" — phrasal verb of "${q.base}"`,
    example: q.example || "",
    phrase: q.correct,
    _favKey: `${q.base}__${q.correct}__${q.level || "B1"}`,
  }));
}

// ── Mic wave animation ─────────────────────────────────────────────────────
const MicWave = ({ active }) => (
  <div className={`spk-wave${active ? " is-on" : ""}`} aria-hidden>
    {[0, 1, 2, 3, 4].map((i) => (
      <span key={i} style={{ animationDelay: `${i * 0.12}s` }} />
    ))}
  </div>
);

const MIC_LABEL = {
  idle: "Söyle",
  listening: "Dinliyorum… durdur",
  processing: "İşleniyor…",
  correct: "Doğru",
  wrong: "Yeniden dene",
};

const MicButton = ({ status, onClick, idleLabel, id }) => (
  <button
    id={id}
    type="button"
    className={`spk-mic is-${status}`}
    onClick={onClick}
    disabled={status === "processing" || status === "correct"}
    aria-label={status === "listening" ? "Kaydı durdur" : idleLabel}
  >
    <span className="spk-mic-icon"><Icon name={status === "correct" ? "check" : status === "wrong" ? "repeat" : "mic"} size={22} /></span>
    <span>{status === "idle" ? idleLabel : MIC_LABEL[status]}</span>
  </button>
);

// ── createRecognizer helper ─────────────────────────────────────────────────
/**
 * Creates a Web Speech API recognizer.
 * Uses `resultReceived` ref to distinguish "ended with result" vs "ended silently".
 */
function createRecognizer({ onSpoken, onError, resultReceivedRef, setListening, setIdle }) {
  if (!SR) return null;
  const rec = new SR();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  rec.continuous = false;

  rec.onstart = () => setListening();

  rec.onresult = (e) => {
    resultReceivedRef.current = true;
    const results = e.results[0];
    let best = "", bestConf = -1;
    for (let i = 0; i < results.length; i++) {
      if (results[i].confidence > bestConf) { bestConf = results[i].confidence; best = results[i].transcript; }
    }
    onSpoken(best.trim());
  };

  rec.onerror = (e) => {
    resultReceivedRef.current = true; // prevent onend from overwriting
    if (e.error === "not-allowed" || e.error === "permission-denied") {
      onError("Mikrofon erişimi reddedildi. Tarayıcı ayarlarından izin ver.");
    } else if (e.error === "no-speech") {
      onError("Ses algılanamadı. Tekrar dene.");
    } else if (e.error === "network") {
      onError("Ağ hatası. İnternet bağlantını kontrol et.");
    } else if (e.error !== "aborted") {
      onError(`Tanıma hatası: ${e.error}`);
    }
    setIdle();
  };

  rec.onend = () => {
    // If onresult never fired (silent stop / timeout), reset to idle gracefully
    if (!resultReceivedRef.current) {
      setIdle();
    }
  };

  return rec;
}

// ── Voice Picker modal ─────────────────────────────────────────────────────
const VoicePicker = ({ voices, selectedURI, onSelect, onClose }) => (
  <div className="spk-overlay" role="dialog" aria-modal="true" aria-label="Ses seç" onClick={onClose}>
    <div className="spk-modal" onClick={(e) => e.stopPropagation()}>
      <div className="spk-modal-head">
        <strong>Ses seç</strong>
        <button type="button" className="sec-icon-btn" onClick={onClose} aria-label="Kapat"><Icon name="close" size={18} /></button>
      </div>
      <p className="sec-muted">Cümleyi okuyacak sesi seç.</p>
      <div className="spk-voice-list">
        <button type="button" className={`spk-voice${!selectedURI ? " is-on" : ""}`} onClick={() => onSelect(null)}>
          <span>Varsayılan ses</span>
          <em>en-US</em>
        </button>
        {voices.map((v) => (
          <button
            key={v.voiceURI}
            type="button"
            className={`spk-voice${selectedURI === v.voiceURI ? " is-on" : ""}`}
            onClick={() => onSelect(v.voiceURI)}
          >
            <span>{v.name}</span>
            <em>{v.lang}</em>
          </button>
        ))}
      </div>
    </div>
  </div>
);

// ── Sentence Practice Panel ────────────────────────────────────────────────
const SentencePanel = ({
  sentence, onVoicePickerOpen, onCancel, onSpeak,
  sentStatus, sentFeedback, sentSpoken, onMicClick, onRetry,
}) => (
  <div className="spk-sentence">
    <div className="spk-sentence-head">
      <span className="sec-label"><Icon name="quote" size={14} /> Cümle pratiği</span>
      <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={onCancel}>
        <Icon name="close" size={15} /> Kapat
      </button>
    </div>

    <p className="spk-sentence-text" lang="en">{sentence}</p>

    <div className="spk-row">
      <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={onSpeak}>
        <Icon name="volume" size={16} /> Dinle
      </button>
      <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={onVoicePickerOpen}>
        <Icon name="sliders" size={16} /> Ses seç
      </button>
    </div>

    <div className="spk-mic-area">
      <MicWave active={sentStatus === "listening"} />
      <MicButton id="sp-sent-mic-btn" status={sentStatus} onClick={onMicClick} idleLabel="Cümleyi söyle" />
      {sentStatus === "listening" && <p className="sec-muted">Cümleyi söyle, bitince durdurabilirsin.</p>}
    </div>

    {(sentStatus === "correct" || sentStatus === "wrong" || (sentStatus === "idle" && sentFeedback)) && (
      <div className={`sec-verdict ${sentStatus === "correct" ? "is-good" : "is-bad"}`}>
        <div>
          <p>{sentFeedback}</p>
          {sentSpoken && <p className="spk-heard">Duyulan: <b>“{sentSpoken}”</b></p>}
        </div>
        {sentStatus === "wrong" && (
          <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={onRetry}>
            <Icon name="repeat" size={15} /> Yeniden dene
          </button>
        )}
      </div>
    )}
  </div>
);

// ══════════════════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════
const SpeakingView = ({
  words = [],
  playSound,
  onTrackAnswer,
  // Favorites props are optional (gracefully ignored if not passed)
  favorites: _favsUnused,
  toggleWordFavorite: _twf,
  toggleSynFavorite: _tsf,
  togglePhrasalFavorite: _tpf,
}) => {
  // ── Core state ──────────────────────────────────────────────────────────
  const [mode, setMode]     = useState("words");
  const [level, setLevel]   = useState("ALL");
  const [idx, setIdx]       = useState(0);
  const [score, setScore]   = useState({ correct: 0, wrong: 0 });
  const [poolReady, setPoolReady] = useState(false);
  const [allPool, setAllPool]     = useState([]);

  // ── Word recognition state ───────────────────────────────────────────────
  const [wordStatus, setWordStatus]     = useState("idle");
  const [wordSpoken, setWordSpoken]     = useState("");
  const [wordFeedback, setWordFeedback] = useState("");
  const [wordMicErr, setWordMicErr]     = useState("");

  // ── Sentence panel state ─────────────────────────────────────────────────
  const [sentOpen, setSentOpen]         = useState(false);
  const [sentence, setSentence]         = useState("");
  const [sentStatus, setSentStatus]     = useState("idle");
  const [sentSpoken, setSentSpoken]     = useState("");
  const [sentFeedback, setSentFeedback] = useState("");

  // ── Voice ────────────────────────────────────────────────────────────────
  const [voices, setVoices]                   = useState([]);
  const [selectedVoice, setSelectedVoice]     = useState(null);
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);

  // ── Favorites (localStorage) ─────────────────────────────────────────────
  const [favKeys, setFavKeys] = useState(() => loadFavs());

  // ── Browser support ──────────────────────────────────────────────────────
  const [browserOk, setBrowserOk] = useState(true);

  // ── Refs ─────────────────────────────────────────────────────────────────
  const wordRecRef       = useRef(null);     // word recognition instance
  const sentRecRef       = useRef(null);     // sentence recognition instance
  const wordResultRef    = useRef(false);    // did word rec get a result?
  const sentResultRef    = useRef(false);    // did sentence rec get a result?
  const advanceTimer     = useRef(null);

  // ── Stop helpers (safe, no-throw) ────────────────────────────────────────
  const stopWordRec = useCallback(() => {
    try { wordRecRef.current?.abort(); } catch (_) { /**/ }
    wordRecRef.current = null;
  }, []);

  const stopSentRec = useCallback(() => {
    try { sentRecRef.current?.abort(); } catch (_) { /**/ }
    sentRecRef.current = null;
  }, []);

  // ── Load voices ──────────────────────────────────────────────────────────
  useEffect(() => {
    const load = () => {
      const v = window.speechSynthesis?.getVoices() || [];
      setVoices(v.filter((x) => x.lang.startsWith("en")));
    };
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener("voiceschanged", load);
  }, []);

  // ── Feature detect ───────────────────────────────────────────────────────
  useEffect(() => { if (!SR) setBrowserOk(false); }, []);

  // ── Build pool ───────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setPoolReady(false);
    const t = setTimeout(() => {
      if (cancelled) return;
      const pool = [
        ...buildWordsPool(words),
        ...buildSynonymsPool(),
        ...buildPhrasalPool(),
      ];
      if (!cancelled) { setAllPool(pool); setPoolReady(true); }
    }, 30);
    return () => { cancelled = true; clearTimeout(t); };
  }, [words]);

  // ── Computed pool ────────────────────────────────────────────────────────
  const pool = useMemo(() => {
    if (!poolReady) return [];
    const filtered = allPool.filter(
      (q) => q.mode === mode && (level === "ALL" || q.level === level)
    );
    return shuffle(filtered);
  }, [allPool, poolReady, mode, level]);

  const question   = pool.length > 0 ? pool[idx % pool.length] : null;
  const questionNo = pool.length > 0 ? (idx % pool.length) + 1 : 0;
  const progress   = pool.length > 0 ? Math.round(questionNo / pool.length * 100) : 0;

  // ── Favorites computed ───────────────────────────────────────────────────
  const isFavorite = useMemo(() => {
    if (!question) return false;
    return favKeys.has(question._favKey || question.target);
  }, [question, favKeys]);

  const handleToggleFav = useCallback(() => {
    if (!question) return;
    const key = question._favKey || question.target;
    setFavKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveFavs(next);
      return next;
    });
  }, [question]);

  // ── Reset on mode/level/pool change ─────────────────────────────────────
  useEffect(() => {
    setIdx(0);
    setWordStatus("idle"); setWordSpoken(""); setWordFeedback(""); setWordMicErr("");
    setSentOpen(false); setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
    stopWordRec(); stopSentRec();
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, [mode, level, poolReady, stopWordRec, stopSentRec]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => () => {
    stopWordRec(); stopSentRec();
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    window.speechSynthesis?.cancel();
  }, [stopWordRec, stopSentRec]);

  // ── advance ──────────────────────────────────────────────────────────────
  const advance = useCallback(() => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    stopWordRec(); stopSentRec();
    setWordStatus("idle"); setWordSpoken(""); setWordFeedback(""); setWordMicErr("");
    setSentOpen(false); setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
    setIdx((i) => i + 1);
  }, [stopWordRec, stopSentRec]);

  // ── Evaluate word ────────────────────────────────────────────────────────
  const evaluateWord = useCallback((spoken) => {
    if (!question) return;
    const sim          = similarity(spoken, question.target);
    const targetTokens = normalize(question.target).split(" ");
    const spNorm       = normalize(spoken);
    const allFound     = targetTokens.length > 1 && targetTokens.every((t) => spNorm.includes(t));
    const isCorrect    = sim >= WORD_PASS || allFound;

    setWordSpoken(spoken);
    setWordStatus(isCorrect ? "correct" : "wrong");
    setWordFeedback(
      isCorrect
        ? "Doğru söyledin."
        : `Doğrusu: "${question.target}". Bir kez dinleyip yeniden dene.`
    );
    if (isCorrect) { setScore((s) => ({ ...s, correct: s.correct + 1 })); playSound?.("correct"); }
    else           { setScore((s) => ({ ...s, wrong:   s.wrong   + 1 })); playSound?.("wrong"); }
    onTrackAnswer?.("speaking", isCorrect, question.level || "ALL", question.target);
    if (isCorrect) advanceTimer.current = setTimeout(advance, 1500);
  }, [question, playSound, onTrackAnswer, advance]);

  // ── Evaluate sentence ────────────────────────────────────────────────────
  const evaluateSentence = useCallback((spoken) => {
    const isCorrect = sentenceMatch(spoken, sentence);
    setSentSpoken(spoken);
    setSentStatus(isCorrect ? "correct" : "wrong");
    setSentFeedback(
      isCorrect
        ? "Cümleyi doğru söyledin."
        : "Biraz farklı duyuldu. Cümleyi bir kez dinleyip yeniden dene."
    );
    playSound?.(isCorrect ? "correct" : "wrong");
  }, [sentence, playSound]);

  // ── Start word recognition ───────────────────────────────────────────────
  const startWordRec = useCallback(() => {
    if (!SR || !question) return;
    setWordMicErr(""); setWordSpoken(""); setWordFeedback("");
    stopWordRec();
    wordResultRef.current = false;

    const rec = createRecognizer({
      onSpoken:          (t) => { setWordStatus("processing"); evaluateWord(t); },
      onError:           (msg) => setWordMicErr(msg),
      resultReceivedRef: wordResultRef,
      setListening:      () => setWordStatus("listening"),
      setIdle:           () => setWordStatus("idle"),
    });
    if (!rec) return;
    wordRecRef.current = rec;
    try { rec.start(); } catch (err) { setWordMicErr("Mikrofon başlatılamadı: " + err.message); }
  }, [question, stopWordRec, evaluateWord]);

  // ── Start sentence recognition ───────────────────────────────────────────
  const startSentRec = useCallback(() => {
    if (!SR) return;
    setSentSpoken(""); setSentFeedback("");
    stopSentRec();
    sentResultRef.current = false;

    const rec = createRecognizer({
      onSpoken:          (t) => { setSentStatus("processing"); evaluateSentence(t); },
      onError:           (msg) => { setSentStatus("idle"); setSentFeedback(msg); },
      resultReceivedRef: sentResultRef,
      setListening:      () => setSentStatus("listening"),
      setIdle:           () => setSentStatus("idle"),
    });
    if (!rec) return;
    sentRecRef.current = rec;
    try { rec.start(); } catch (err) { setSentStatus("idle"); setSentFeedback("Mikrofon başlatılamadı: " + err.message); }
  }, [stopSentRec, evaluateSentence]);

  // ── Button handlers ──────────────────────────────────────────────────────
  const handleWordMicClick = () => {
    if (wordStatus === "listening") { stopWordRec(); setWordStatus("idle"); }
    else if (wordStatus === "idle" || wordStatus === "wrong") startWordRec();
  };

  const handleSentMicClick = () => {
    if (sentStatus === "listening") { stopSentRec(); setSentStatus("idle"); }
    else if (sentStatus === "idle" || sentStatus === "wrong") startSentRec();
  };

  const handleSpeak = () => speakTextWithVoice(question?.target || "", selectedVoice, 0.78);

  const handleOpenSentence = () => {
    if (!question) return;
    stopWordRec();
    setSentence(generateSentence(question.target, question.example));
    setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
    setSentOpen(true);
  };

  const handleCancelSentence = () => {
    stopSentRec();
    setSentOpen(false);
    setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
  };

  const handleSentenceSpeak = () => speakTextWithVoice(sentence, selectedVoice, 0.78);

  const handleSentenceRetry = () => {
    setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
  };

  const handleVoiceSelect = (uri) => { setSelectedVoice(uri); setVoicePickerOpen(false); };

  const handlePrev = () => {
    stopWordRec(); stopSentRec();
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setIdx((i) => Math.max(0, i - 1));
    setWordStatus("idle"); setWordSpoken(""); setWordFeedback(""); setWordMicErr("");
    setSentOpen(false); setSentStatus("idle"); setSentSpoken(""); setSentFeedback("");
  };

  // ── Unsupported browser ──────────────────────────────────────────────────
  if (!browserOk) {
    return (
      <div className="sec-page sec-page--narrow">
        <SecHeader eyebrow="Pratik · Konuşma" icon="mic" title="Konuşma pratiği" />
        <div className="sec-empty">
          <span className="sec-empty-icon"><Icon name="mic" size={22} /></span>
          <h3>Bu tarayıcı ses tanımayı desteklemiyor</h3>
          <p>Konuşma pratiği <strong>Google Chrome</strong> veya <strong>Microsoft Edge</strong> ile çalışır.</p>
        </div>
      </div>
    );
  }

  const modeLabel = MODES.find((m) => m.id === mode)?.label;

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="sec-page sec-page--narrow spk-page">
      {voicePickerOpen && (
        <VoicePicker
          voices={voices}
          selectedURI={selectedVoice}
          onSelect={handleVoiceSelect}
          onClose={() => setVoicePickerOpen(false)}
        />
      )}

      <SecHeader
        eyebrow="Pratik · Konuşma"
        icon="mic"
        title="Sesli söyle"
        sub={poolReady ? "Kelimeyi ya da ifadeyi söyle, telaffuzun anında kontrol edilsin." : "Sorular hazırlanıyor…"}
        actions={
          <div className="spk-score" aria-label="Skor">
            <span className="is-good"><Icon name="check" size={14} /> {score.correct}</span>
            <span className="is-bad"><Icon name="x" size={14} /> {score.wrong}</span>
          </div>
        }
      />

      <div className="spk-controls" style={!poolReady ? { opacity: 0.5, pointerEvents: "none" } : undefined}>
        <Chips
          label="Çalışma türü"
          value={mode}
          onChange={setMode}
          options={MODES.map((m) => ({ value: m.id, label: m.label, icon: m.icon }))}
        />
        <Chips label="Seviye" value={level} onChange={setLevel} options={SPEAK_LEVELS} />
      </div>

      <div className="sec-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <span style={{ width: `${progress}%` }} />
      </div>

      {poolReady && pool.length === 0 && (
        <div className="sec-empty">
          <span className="sec-empty-icon"><Icon name="info" size={22} /></span>
          <h3>Bu seviyede soru yok</h3>
          <p>Başka bir seviye seç.</p>
        </div>
      )}

      {poolReady && pool.length > 0 && question && (
        <section className={`sec-card spk-card${wordStatus === "correct" ? " is-good" : wordStatus === "wrong" ? " is-bad" : ""}`}>
          <div className="spk-meta">
            <span className="sec-level">{question.level}</span>
            <span className="sec-muted">{modeLabel} · {questionNo}/{pool.length}</span>
          </div>

          <p className="spk-prompt">
            {mode === "words"    && "Bu kelimeyi söyle"}
            {mode === "synonyms" && "Bu kelimenin eş anlamlısını söyle"}
            {mode === "phrasal"  && "Bu fiilin phrasal verb hâlini söyle"}
          </p>

          <div className="spk-word">
            <h2 lang="en">{question.display}</h2>
            <div className="spk-word-actions">
              <button type="button" className="sec-icon-btn" onClick={handleSpeak} aria-label="Doğru telaffuzu dinle" title="Dinle">
                <Icon name="volume" size={19} />
              </button>
              <button
                type="button"
                className={`sec-icon-btn sec-fav${isFavorite ? " is-on" : ""}`}
                onClick={handleToggleFav}
                aria-pressed={isFavorite}
                aria-label={isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
              >
                <Icon name="star" size={18} />
              </button>
            </div>
          </div>

          {(mode === "synonyms" || mode === "phrasal") && (
            <p className="spk-target">Hedef: <b lang="en">{question.phrase}</b></p>
          )}

          {(question.hint || question.example) && (
            <dl className="spk-info">
              {question.hint && (<><dt>Anlam</dt><dd>{question.hint}</dd></>)}
              {question.example && (<><dt>Örnek</dt><dd lang="en"><i>{question.example}</i></dd></>)}
            </dl>
          )}

          {sentOpen ? (
            <SentencePanel
              sentence={sentence}
              onVoicePickerOpen={() => setVoicePickerOpen(true)}
              onCancel={handleCancelSentence}
              onSpeak={handleSentenceSpeak}
              sentStatus={sentStatus}
              sentFeedback={sentFeedback}
              sentSpoken={sentSpoken}
              onMicClick={handleSentMicClick}
              onRetry={handleSentenceRetry}
            />
          ) : (
            <>
              <div className="spk-mic-area">
                <MicWave active={wordStatus === "listening"} />
                <MicButton id="sp-mic-btn" status={wordStatus} onClick={handleWordMicClick} idleLabel="Söyle" />
                {wordStatus === "listening" && <p className="sec-muted">Seni dinliyorum…</p>}
              </div>

              {wordMicErr && <div className="sec-verdict is-bad" role="alert"><p>{wordMicErr}</p></div>}

              {(wordStatus === "correct" || wordStatus === "wrong") && (
                <div className={`sec-verdict ${wordStatus === "correct" ? "is-good" : "is-bad"}`}>
                  <div>
                    <p>{wordFeedback}</p>
                    {wordSpoken && <p className="spk-heard">Duyulan: <b>“{wordSpoken}”</b></p>}
                  </div>
                </div>
              )}

              <button type="button" className="spk-sentence-open" onClick={handleOpenSentence}>
                <Icon name="quote" size={16} />
                <span>Bu kelimeyle bir cümle söyle</span>
                <Icon name="chevronRight" size={16} />
              </button>
            </>
          )}

          <div className="spk-nav">
            <button type="button" className="sec-btn sec-btn--ghost" onClick={handlePrev} disabled={idx === 0}>
              <Icon name="chevronLeft" size={16} /> Önceki
            </button>
            <button type="button" className="sec-btn sec-btn--primary" onClick={advance}>
              Sonraki <Icon name="chevronRight" size={16} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

export default SpeakingView;
