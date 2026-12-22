import React, { useEffect, useMemo, useRef, useState } from "react";
import { buildPhrasalQuestionPool } from "../utils/questionGenerators";
import Icon from "./Icon";
import { SecHeader, Chips } from "./sections/SecParts";
import "./sections/sections.css";

const LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  const str = String(s || "");
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleSeeded(arr, seed) {
  const out = [...arr];
  const rnd = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
const RECENT_LIMIT = 50;
const keyOf = (q) => `${q?.level || "ALL"}__${q?.base || ""}__${q?.correct || ""}`;

const PhrasalVerbsView = ({ playSound, onTrackAnswer, words }) => {
  const [level, setLevel] = useState("ALL");
  const [index, setIndex] = useState(0);
  // Verilen cevaplar: geri dönülen soru cevaplanmış hâliyle açılır, yeniden cevaplanamaz.
  const [answers, setAnswers] = useState({});
  const [isLocked, setIsLocked] = useState(false);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });
  const [recentKeys, setRecentKeys] = useState([]);
  const autoNextTimer = useRef(null);
  const [allQuestions, setAllQuestions] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const t0 = setTimeout(() => {
      if (!cancelled) setAllQuestions(null);
    }, 0);
    const t = setTimeout(() => {
      try {
        const pool = buildPhrasalQuestionPool(words);
        if (!cancelled) setAllQuestions(pool);
      } catch {
        if (!cancelled) setAllQuestions([]);
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t0);
      clearTimeout(t);
    };
  }, [words]);

  useEffect(() => {
    if (Array.isArray(allQuestions)) {
      const t = setTimeout(() => {
        setIndex(0);
        setIsLocked(false);
        setRecentKeys([]);
      }, 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [allQuestions]);

  const filtered = useMemo(() => {
    if (!allQuestions || allQuestions.length === 0) return [];
    return level === "ALL" ? allQuestions : allQuestions.filter((item) => item.level === level);
  }, [allQuestions, level]);

  const randomizedPool = useMemo(() => shuffleSeeded(filtered, hashStr(filtered.map((q) => q.correct).join("|"))), [filtered]);

  const question = randomizedPool[index % Math.max(1, randomizedPool.length)];
  const selected = (question && answers[keyOf(question)]) || "";
  const questionNo = (index % Math.max(1, randomizedPool.length)) + 1;
  const total = Math.max(1, randomizedPool.length);
  const progress = Math.round((questionNo / total) * 100);
  const recentSet = useMemo(() => new Set(recentKeys), [recentKeys]);
  const options = useMemo(() => {
    if (!question) return [];
    const list = [...(question.options || [])];
    const uniq = Array.from(new Set(list)).slice(0, 4);
    return shuffleSeeded(uniq, hashStr(`${question.correct}__${index}`));
  }, [question, index]);

  const answer = (value) => {
    if (!question || selected || isLocked) return;
    setIsLocked(true);
    setAnswers((prev) => ({ ...prev, [keyOf(question)]: value }));
    const isCorrect = value === question.correct;
    if (isCorrect) {
      setScore((s) => ({ ...s, correct: s.correct + 1 }));
      if (playSound) playSound("correct");
    } else {
      setScore((s) => ({ ...s, wrong: s.wrong + 1 }));
      if (playSound) playSound("wrong");
    }
    if (onTrackAnswer) {
      onTrackAnswer("phrasal", isCorrect, question.level || "ALL", keyOf(question));
    }
    if (isCorrect) {
      autoNextTimer.current = setTimeout(() => {
        next();
      }, 650);
    } else {
      setIsLocked(false);
    }
  };

  const next = () => {
    if (autoNextTimer.current) clearTimeout(autoNextTimer.current);
    if (!randomizedPool || randomizedPool.length === 0) return;
    const len = randomizedPool.length;
    const currentKey = keyOf(question);
    setRecentKeys((prev) => [...prev, currentKey].slice(-RECENT_LIMIT));
    setIsLocked(false);
    let nextIndex = index;
    for (let tries = 0; tries < len; tries += 1) {
      nextIndex = (nextIndex + 1) % len;
      const candidate = randomizedPool[nextIndex];
      const k = keyOf(candidate);
      if (len <= RECENT_LIMIT || !recentSet.has(k) || tries === len - 1) break;
    }
    if (nextIndex <= index) setAnswers({}); // deste bitti: yeni tur
    setIndex(nextIndex);
  };

  const prev = () => {
    if (autoNextTimer.current) clearTimeout(autoNextTimer.current);
    setIndex((i) => Math.max(0, i - 1));
    setIsLocked(false);
  };

  return (
    <div className="synonyms-view sec-page sec-page--narrow">
      <SecHeader
        eyebrow="Oyun · Phrasal verbs"
        icon="puzzle"
        title="Doğru phrasal verb"
        sub={allQuestions === null ? "Sorular hazırlanıyor…" : `Fiile uyan doğru phrasal verb seçeneğini bul. Seviye seçerek zorluğu ayarla · ${randomizedPool.length} soru`}
      />

      <div className="syn-controls" aria-busy={allQuestions === null}>
        <Chips
          options={LEVELS.map((lv) => ({ value: lv, label: lv === "ALL" ? "Tümü" : lv, disabled: allQuestions === null }))}
          value={level}
          onChange={(lv) => {
            setLevel(lv);
            setIndex(0);
            setRecentKeys([]);
          }}
          label="Seviye"
        />
        <div className="syn-score" aria-label="Skor">
          <span className="is-good"><Icon name="check" size={15} /> {score.correct}</span>
          <span className="is-bad"><Icon name="x" size={15} /> {score.wrong}</span>
        </div>
      </div>
      <div className="syn-progress">
        <div className="syn-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {allQuestions !== null && randomizedPool.length === 0 && (
        <div className="empty-state">Bu seviyede phrasal verb verisi bulunamadı.</div>
      )}

      {allQuestions !== null && randomizedPool.length > 0 && (
        <div className="syn-quiz-card">
          <div className="syn-meta">
            <span className="syn-level-badge">{question.level}</span>
            <span className="syn-qno">Soru {questionNo}/{total}</span>
          </div>
          <h3 lang="en">{question.base}</h3>
          <p>Doğru phrasal verb seçeneğini seç:</p>
          {question.meaning && <p className="syn-sub">Not: {question.meaning}</p>}
          {question.example && <p className="syn-sub">Örnek: {question.example}</p>}
          <div className="syn-options">
            {options.map((opt) => (
              <button
                key={opt}
                className={`syn-option ${
                  selected ? (opt === question.correct ? "correct" : opt === selected ? "wrong" : "") : ""
                }`}
                onClick={() => answer(opt)}
                disabled={Boolean(selected)}
              >
                {opt}
              </button>
            ))}
          </div>
          {selected && (
            <div className="syn-result">
              {selected === question.correct ? "Doğru." : `Doğru cevap: ${question.correct}`}
            </div>
          )}
          <div className="syn-nav-buttons">
            <button className="syn-prev-btn" onClick={prev} disabled={index === 0}><Icon name="chevronLeft" size={16} /> Önceki</button>
            <button className="syn-next-btn" onClick={next}>Sonraki <Icon name="chevronRight" size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhrasalVerbsView;
