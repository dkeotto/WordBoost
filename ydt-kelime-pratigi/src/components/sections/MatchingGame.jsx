import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import { playSound } from "../../utils/gameUtils";
import { shuffle, testPool } from "../../utils/testSession";
import { SecHeader, Chips } from "./SecParts";
import "./sections.css";

const BEST_KEY = "wb_match_best";
const SOURCES = [
  { value: "all", label: "Karışık" },
  { value: "A", label: "A1–A2" },
  { value: "B", label: "B1–B2" },
  { value: "C", label: "C1–C2" },
  { value: "ydt", label: "YDT" },
];
const PAIRS = [
  { value: 6, label: "6 çift" },
  { value: 8, label: "8 çift" },
];

function readBest() {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function scoreFor(seconds, moves, pairs) {
  const extra = Math.max(0, moves - pairs);
  return Math.max(100, 1000 + Math.max(0, 240 - seconds) * 3 - extra * 25);
}

function clock(sec) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export default function MatchingGame({ words, setCurrentView }) {
  const [phase, setPhase] = useState("start"); // start | play | done
  const [source, setSource] = useState("all");
  const [pairs, setPairs] = useState(8);
  const [cards, setCards] = useState([]);
  const [open, setOpen] = useState([]); // seçili kart kimlikleri
  const [matched, setMatched] = useState([]); // eşleşen çift numaraları
  const [missed, setMissed] = useState([]); // kısa süre kırmızı yanan kartlar
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [best, setBest] = useState(readBest);
  const [result, setResult] = useState(null);
  const missTimer = useRef(null);

  const pool = useMemo(
    () => testPool(words, [], source).filter((w) => w.term && w.meaning && w.meaning.length <= 60),
    [words, source],
  );

  useEffect(() => {
    if (phase !== "play") return undefined;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => () => clearTimeout(missTimer.current), []);

  const start = () => {
    const chosen = shuffle(pool).slice(0, pairs);
    const deck = [];
    chosen.forEach((w, i) => {
      deck.push({ id: `t${i}`, pair: i, kind: "term", text: w.term });
      deck.push({ id: `m${i}`, pair: i, kind: "meaning", text: w.meaning });
    });
    clearTimeout(missTimer.current);
    setCards(shuffle(deck));
    setOpen([]);
    setMatched([]);
    setMissed([]);
    setMoves(0);
    setSeconds(0);
    setResult(null);
    setPhase("play");
  };

  const pick = (card) => {
    if (phase !== "play" || matched.includes(card.pair) || open.includes(card.id) || missed.length) return;
    if (open.length === 0) {
      setOpen([card.id]);
      return;
    }
    const first = cards.find((c) => c.id === open[0]);
    setMoves((m) => m + 1);
    if (first && first.pair === card.pair && first.kind !== card.kind) {
      playSound("correct");
      const nextMatched = [...matched, card.pair];
      setMatched(nextMatched);
      setOpen([]);
      if (nextMatched.length === pairs) {
        const score = scoreFor(seconds, moves + 1, pairs);
        const record = score > best;
        if (record) {
          setBest(score);
          try { localStorage.setItem(BEST_KEY, String(score)); } catch { /* depolama kapalı olabilir */ }
        }
        setResult({ score, record, moves: moves + 1, seconds });
        setPhase("done");
      }
    } else {
      playSound("wrong");
      setOpen([]);
      setMissed([open[0], card.id]);
      missTimer.current = setTimeout(() => setMissed([]), 650);
    }
  };

  if (phase === "start") {
    return (
      <div className="sec-page sec-page--narrow">
        <SecHeader eyebrow="Oyun" icon="grid" title="Eşleştirme" sub="Her İngilizce kelimeyi Türkçe anlamıyla eşleştir. Ne kadar hızlı ve az hamleyle bitirirsen puanın o kadar yüksek." />
        <section className="sec-card sec-setup">
          <div className="sec-field">
            <span className="sec-label">Kelimeler</span>
            <Chips options={SOURCES.map((s) => ({ ...s, disabled: testPool(words, [], s.value).length < 8 }))} value={source} onChange={setSource} label="Kelime seviyesi" />
          </div>
          <div className="sec-field">
            <span className="sec-label">Zorluk</span>
            <Chips options={PAIRS} value={pairs} onChange={setPairs} label="Çift sayısı" />
          </div>
          <button type="button" className="sec-btn sec-btn--primary sec-btn--block sec-btn--lg" onClick={start} disabled={pool.length < pairs}>
            <Icon name="play" size={18} /> Oyunu başlat
          </button>
          <ul className="sec-facts">
            <li><Icon name="target" size={15} /> Süre ve hamle puanı belirler</li>
            <li><Icon name="trophy" size={15} /> En iyi skorun: <b>{best || "henüz yok"}</b></li>
          </ul>
        </section>
      </div>
    );
  }

  if (phase === "done" && result) {
    return (
      <div className="sec-page sec-page--narrow">
        <section className="sec-card sec-result">
          <span className="sec-result-badge"><Icon name="trophy" size={26} /></span>
          <h2>{result.record ? "Yeni rekor!" : "Tamamlandı"}</h2>
          <p className="sec-muted">{pairs} çifti {clock(result.seconds)} sürede, {result.moves} hamlede eşleştirdin.</p>
          <dl className="sec-stats">
            <div><dt>Puan</dt><dd className="is-brand">{result.score}</dd></div>
            <div><dt>Süre</dt><dd>{clock(result.seconds)}</dd></div>
            <div><dt>Hamle</dt><dd>{result.moves}</dd></div>
            <div><dt>En iyi</dt><dd>{best}</dd></div>
          </dl>
          <div className="sec-actions">
            <button type="button" className="sec-btn sec-btn--primary" onClick={start}><Icon name="repeat" size={16} /> Tekrar oyna</button>
            <button type="button" className="sec-btn" onClick={() => setPhase("start")}>Ayarlar</button>
            <button type="button" className="sec-btn sec-btn--ghost" onClick={() => setCurrentView("practice")}>Çalışmaya dön</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="sec-page">
      <div className="sec-quiz-top sec-quiz-top--wide">
        <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={() => setPhase("start")}>
          <Icon name="close" size={15} /> Bırak
        </button>
        <div className="sec-game-stats">
          <span><Icon name="target" size={15} /> {clock(seconds)}</span>
          <span><Icon name="repeat" size={15} /> {moves}</span>
          <span><Icon name="check" size={15} /> {matched.length}/{pairs}</span>
        </div>
      </div>
      <div className="sec-progress"><span style={{ width: `${(matched.length / pairs) * 100}%` }} /></div>
      <div className={`sec-match sec-match--${pairs}`}>
        {cards.map((c) => {
          const isMatched = matched.includes(c.pair);
          const state = isMatched ? " is-matched" : missed.includes(c.id) ? " is-miss" : open.includes(c.id) ? " is-open" : "";
          return (
            <button
              key={c.id}
              type="button"
              className={`sec-match-card sec-match-card--${c.kind}${state}`}
              onClick={() => pick(c)}
              disabled={isMatched}
              aria-pressed={open.includes(c.id)}
            >
              <span className="sec-match-kind">{c.kind === "term" ? "EN" : "TR"}</span>
              <span className="sec-match-text" lang={c.kind === "term" ? "en" : "tr"}>{c.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
