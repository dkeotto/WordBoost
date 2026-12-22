import React, { useEffect, useMemo, useRef, useState } from "react";
import { buildSynonymQuestionPool } from "../utils/questionGenerators";
import Icon from "./Icon";
import { SecHeader, Chips } from "./sections/SecParts";
import "./sections/sections.css";

const LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
const shuffleArray = (arr) => [...arr].sort(() => Math.random() - 0.5);
const RECENT_LIMIT = 50;
const keyOf = (q) => `${q?.level || "ALL"}__${q?.question || ""}__${q?.correct || ""}`;

const SynonymsView = ({ playSound, onTrackAnswer, words }) => {
  const [level, setLevel] = useState("ALL");
  const [questionIndex, setQuestionIndex] = useState(0);
  // Verilen cevaplar: geri dönülen soru cevaplanmış hâliyle açılır, yeniden cevaplanamaz.
  const [answers, setAnswers] = useState({});
  const [isLocked, setIsLocked] = useState(false);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });
  const [recentKeys, setRecentKeys] = useState([]);
  const autoNextTimer = useRef(null);
  /** null = havuz üretiliyor (büyük havuz senkron üretilince UI donmasın) */
  const [allQuestions, setAllQuestions] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const t0 = setTimeout(() => {
      if (!cancelled) setAllQuestions(null);
    }, 0);
    const t = setTimeout(() => {
      try {
        const pool = buildSynonymQuestionPool(words);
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
        setQuestionIndex(0);
        setIsLocked(false);
        setRecentKeys([]);
      }, 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [allQuestions]);

  const questionPool = useMemo(() => {
    if (!allQuestions || allQuestions.length === 0) return [];
    if (level === "ALL") return allQuestions;
    return allQuestions.filter((item) => item.level === level);
  }, [allQuestions, level]);

  const randomizedPool = useMemo(() => shuffleArray(questionPool), [questionPool]);

  const question = randomizedPool[questionIndex % Math.max(1, randomizedPool.length)];
  const selected = (question && answers[keyOf(question)]) || "";
  const correct = question?.correct || "";
  const questionNo = (questionIndex % Math.max(1, randomizedPool.length)) + 1;
  const total = Math.max(1, randomizedPool.length);
  const progress = Math.round((questionNo / total) * 100);

  const recentSet = useMemo(() => new Set(recentKeys), [recentKeys]);

  const advance = (delta) => {
    if (autoNextTimer.current) clearTimeout(autoNextTimer.current);
    if (!randomizedPool || randomizedPool.length === 0) return;
    const len = randomizedPool.length;
    const currentKey = keyOf(question);
    setRecentKeys((prev) => {
      const next = [...prev, currentKey].slice(-RECENT_LIMIT);
      return next;
    });
    setIsLocked(false);

    if (delta < 0) {
      setQuestionIndex((i) => Math.max(0, i - 1));
      return;
    }

    // Son N soruyu mümkün oldukça tekrar etmeden ilerle
    let nextIndex = questionIndex;
    for (let tries = 0; tries < len; tries += 1) {
      nextIndex = (nextIndex + 1) % len;
      const candidate = randomizedPool[nextIndex];
      const k = keyOf(candidate);
      if (len <= RECENT_LIMIT || !recentSet.has(k) || tries === len - 1) break;
    }
    if (nextIndex <= questionIndex) setAnswers({}); // deste bitti: yeni tur
    setQuestionIndex(nextIndex);
  };

  const options = useMemo(() => {
    if (!question) return [];
    return [...question.options];
  }, [question]);

  const answer = (value) => {
    if (!question || selected || isLocked) return;
    setIsLocked(true);
    setAnswers((prev) => ({ ...prev, [keyOf(question)]: value }));
    const isCorrect = value === correct;
    if (isCorrect) {
      setScore((s) => ({ ...s, correct: s.correct + 1 }));
      if (playSound) playSound("correct");
    } else {
      setScore((s) => ({ ...s, wrong: s.wrong + 1 }));
      if (playSound) playSound("wrong");
    }
    if (onTrackAnswer) {
      onTrackAnswer("synonyms", isCorrect, question.level || "ALL", keyOf(question));
    }
    if (isCorrect) {
      autoNextTimer.current = setTimeout(() => {
        advance(1);
      }, 650);
    } else {
      setIsLocked(false);
    }
  };

  const next = () => {
    advance(1);
  };

  const prev = () => {
    advance(-1);
  };

  return (
    <div className="synonyms-view sec-page sec-page--narrow">
      <SecHeader
        eyebrow="Oyun · Eş anlamlılar"
        icon="link"
        title="Eş anlamlıyı bul"
        sub={allQuestions === null ? "Sorular hazırlanıyor…" : `Her kelimenin en yakın eş anlamlısını seç. Seviye seçerek zorluğu ayarla · ${randomizedPool.length} soru`}
      />

      <div className="syn-controls" aria-busy={allQuestions === null}>
        <Chips
          options={LEVELS.map((lv) => ({ value: lv, label: lv === "ALL" ? "Tümü" : lv, disabled: allQuestions === null }))}
          value={level}
          onChange={(lv) => {
            setLevel(lv);
            setQuestionIndex(0);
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
        <div className="empty-state">Bu seviyede eş anlam verisi bulunamadı.</div>
      )}

      {allQuestions !== null && randomizedPool.length > 0 && (
        <div className="syn-quiz-card">
          <div className="syn-meta">
            <span className="syn-level-badge">{question.level}</span>
            <span className="syn-qno">Soru {questionNo}/{total}</span>
          </div>
          <h3 lang="en">{question.question}</h3>
          <p>Bu kelimenin en yakın eş anlamlısını seç:</p>
          {question.meaning && <p className="syn-sub">Anlam: {question.meaning}</p>}
          {question.example && <p className="syn-sub">Örnek: {question.example}</p>}
          <div className="syn-options">
            {options.map((opt) => (
              <button
                key={opt}
                className={`syn-option ${selected ? (opt === correct ? "correct" : opt === selected ? "wrong" : "") : ""}`}
                onClick={() => answer(opt)}
                disabled={Boolean(selected)}
              >
                {opt}
              </button>
            ))}
          </div>
          {selected && (
            <div className="syn-result">
              {selected === correct ? "Doğru." : `Doğru cevap: ${correct}`}
            </div>
          )}
          <div className="syn-nav-buttons">
            <button className="syn-prev-btn" onClick={prev} disabled={questionIndex === 0}><Icon name="chevronLeft" size={16} /> Önceki</button>
            <button className="syn-next-btn" onClick={next}>Sonraki <Icon name="chevronRight" size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SynonymsView;
