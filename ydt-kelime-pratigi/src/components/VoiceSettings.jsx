import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import {
  ACCENTS,
  RATES,
  canSpeak,
  getVoices,
  onVoicePrefsChange,
  pickVoice,
  readVoicePrefs,
  saveVoicePrefs,
  speak,
  voicesForAccent,
} from "../utils/speech";
import "./VoiceSettings.css";

const SAMPLE = "Consistency is the key to building a strong vocabulary.";

/** "Microsoft Aria Online (Natural) - English (United States)" → "Aria (Natural)" */
function voiceLabel(v) {
  return String(v.name || "")
    .replace(/^(Microsoft|Google|Apple)\s+/i, "")
    .replace(/\s+Online/i, "")
    .replace(/\s*-\s*English.*$/i, "")
    .replace(/\s*\((United|English).*\)$/i, "")
    .trim() || v.name;
}

function useVoices() {
  const [voices, setVoices] = useState(() => getVoices());
  useEffect(() => {
    if (!canSpeak()) return undefined;
    const load = () => setVoices(getVoices());
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    const t = setTimeout(load, 300);
    return () => {
      clearTimeout(t);
      window.speechSynthesis.removeEventListener?.("voiceschanged", load);
    };
  }, []);
  return voices;
}

/** Telaffuz ayarları: aksan, hız ve ses. Tercih bu cihazda saklanır, sitedeki her "dinle" düğmesinde kullanılır. */
export default function VoiceSettings({ label = "Ses", className = "" }) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const pop = useRef(null);
  const [prefs, setPrefs] = useState(readVoicePrefs);
  const voices = useVoices();
  const wrap = useRef(null);
  const id = useId();

  useEffect(() => onVoicePrefsChange(setPrefs), []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrap.current?.contains(e.target) || pop.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll);
    };
  }, [open]);

  const toggle = () => {
    if (!open && wrap.current) {
      const r = wrap.current.getBoundingClientRect();
      // Sayfanın en üst katmanında açılır; masaüstünde düğmenin altına hizalanır
      setAnchor({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
    }
    setOpen((o) => !o);
  };

  if (!canSpeak()) return null;

  const update = (patch) => {
    const next = saveVoicePrefs({ ...prefs, ...patch });
    setPrefs(next);
    return next;
  };
  const list = voicesForAccent(voices, prefs.accent);
  const active = pickVoice(voices, prefs);
  const accent = ACCENTS.find((a) => a.id === prefs.accent);

  return (
    <div className={`vs ${className}`} ref={wrap}>
      <button
        type="button"
        className="vs-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        title="Telaffuz ayarları"
      >
        <Icon name="volume" size={15} />
        <span className="vs-trigger-text">{label}</span>
        <span className="vs-trigger-accent">{accent?.short}</span>
      </button>

      {open ? createPortal(
        <>
        <div className="vs-backdrop" aria-hidden="true" />
        <div className="vs-pop" id={id} role="dialog" aria-label="Telaffuz ayarları" ref={pop} style={anchor ? { top: anchor.top, right: anchor.right } : undefined}>
          <div className="vs-head">
            <strong>Telaffuz</strong>
            <button type="button" className="vs-close" onClick={() => setOpen(false)} aria-label="Kapat">
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="vs-group">
            <span className="vs-label">Aksan</span>
            <div className="vs-seg" role="radiogroup" aria-label="Aksan">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={prefs.accent === a.id}
                  className={prefs.accent === a.id ? "is-on" : ""}
                  onClick={() => { const n = update({ accent: a.id, voiceURI: null }); speak("Hello, nice to meet you.", n); }}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div className="vs-group">
            <span className="vs-label">Hız</span>
            <div className="vs-seg" role="radiogroup" aria-label="Okuma hızı">
              {RATES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={prefs.rate === r.id}
                  className={prefs.rate === r.id ? "is-on" : ""}
                  onClick={() => update({ rate: r.id })}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <label className="vs-group">
            <span className="vs-label">Ses</span>
            <select
              value={prefs.voiceURI && list.some((v) => v.voiceURI === prefs.voiceURI) ? prefs.voiceURI : ""}
              onChange={(e) => { const n = update({ voiceURI: e.target.value || null }); speak(SAMPLE, n); }}
            >
              <option value="">Otomatik: en doğal ses{list[0] ? ` (${voiceLabel(list[0])})` : ""}</option>
              {list.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>{voiceLabel(v)}</option>
              ))}
            </select>
          </label>

          {list.length === 0 ? (
            <p className="vs-note">
              Bu cihazda {accent?.label.toLocaleLowerCase("tr-TR")} aksanlı ses yok{active ? `; en yakın İngilizce ses (${voiceLabel(active)}) kullanılıyor` : ""}.
            </p>
          ) : null}

          <button type="button" className="vs-play" onClick={() => speak(SAMPLE)}>
            <Icon name="play" size={14} /> Örnek dinle
          </button>
          <p className="vs-note">En doğal sesler Chrome, Edge ve Safari'de. Tercihin bu cihazda saklanır.</p>
        </div>
        </>,
        document.body
      ) : null}
    </div>
  );
}
