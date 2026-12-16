import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import { playSound, generateOptions } from "../../utils/gameUtils";
import { shuffle, testPool, testSummary } from "../../utils/testSession";
import { SecHeader, Chips, EmptyState } from "./SecParts";
import { nf } from "./secUtils";
import "./sections.css";

const COUNTS = [10, 20, 30, 50];
const KEYS = ["A", "B", "C", "D"];

function resultLine(percent) {
  if (percent >= 90) return { title: "Harika iş", text: "Bu kelimeler artık senin. Bir üst seviyeyi denemeye hazırsın." };
  if (percent >= 70) return { title: "Çok iyi gidiyorsun", text: "Birkaç kelimeyi tekrar edersen tam puan çok yakın." };
  if (percent >= 50) return { title: "Yarıdan fazlası tamam", text: "Yanlışları bir kez daha geç, farkı hemen göreceksin." };
  return { title: "İyi bir başlangıç", text: "Her test neyi tekrar edeceğini gösterir. Yanlışlarla kısa bir tur yapalım." };
}

function formatDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} dk ${s % 60} sn` : `${s} sn`;
}

export default function TestView({ words, wrongWords = [], setWrongWords, setCurrentView, speakWord, initialSource = "all", onSourceUsed }) {
  const [mode, setMode] = useState("setup"); // setup | test | results
  const [source, setSource] = useState(initialSource);
  const [count, setCount] = useState(10);
  const [direction, setDirection] = useState("EN-TR");
  const [quiz, setQuiz] = useState({ words: [], options: [], index: 0, results: [], picked: null, source: "all", startedAt: 0, endedAt: 0 });
  const advanceRef = useRef(null);

  const pools = useMemo(() => ({
    all: testPool(words, wrongWords, "all"),
    ydt: testPool(words, wrongWords, "ydt"),
    A: testPool(words, wrongWords, "A"),
    B: testPool(words, wrongWords, "B"),
    C: testPool(words, wrongWords, "C"),
    wrong: testPool(words, wrongWords, "wrong"),
  }), [words, wrongWords]);

  const pool = pools[source] || pools.all;
  const minCount = Math.min(5, pool.length);
  const realCount = Math.min(count, pool.length);

  const sourceOptions = [
    { value: "all", label: "Tüm kelimeler", count: nf.format(pools.all.length) },
    { value: "ydt", label: "YDT", count: nf.format(pools.ydt.length), disabled: pools.ydt.length < 4 },
    { value: "A", label: "A1–A2", disabled: pools.A.length < 4 },
    { value: "B", label: "B1–B2", disabled: pools.B.length < 4 },
    { value: "C", label: "C1–C2", disabled: pools.C.length < 4 },
    { value: "wrong", label: "Yanlışlarım", icon: "repeat", count: pools.wrong.length, disabled: pools.wrong.length < 1 },
  ];

  useEffect(() => () => clearTimeout(advanceRef.current), []);

  // "Yanlışlarım → Test et" ile gelinen kaynak bir kez kullanılır
  useEffect(() => {
    if (initialSource !== "all") onSourceUsed?.();
    // yalnızca ilk açılışta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const begin = (list, src) => {
    clearTimeout(advanceRef.current);
    const picked = shuffle(list);
    setQuiz({
      words: picked,
      options: shuffle(generateOptions(picked[0], words)),
      index: 0,
      results: [],
      picked: null,
      source: src,
      startedAt: Date.now(),
      endedAt: 0,
    });
    setMode("test");
  };

  const start = () => {
    if (pool.length < 1) return;
    begin(shuffle(pool).slice(0, Math.max(minCount, realCount)), source);
  };

  const finish = useCallback(() => {
    clearTimeout(advanceRef.current);
    setQuiz((q) => ({ ...q, endedAt: Date.now() }));
    setMode("results");
  }, []);

  const next = useCallback(() => {
    clearTimeout(advanceRef.current);
    setQuiz((q) => {
      if (q.index >= q.words.length - 1) return q;
      const index = q.index + 1;
      return { ...q, index, picked: null, options: shuffle(generateOptions(q.words[index], words)) };
    });
  }, [words]);

  const current = quiz.words[quiz.index];
  const isLast = quiz.index >= quiz.words.length - 1;

  const answer = useCallback((option) => {
    if (mode !== "test" || quiz.picked || !current) return;
    const correct = option.term === current.term;
    playSound(correct ? "correct" : "wrong");
    setQuiz((q) => ({ ...q, picked: option, results: [...q.results, { word: current, selected: option, correct }] }));
    if (setWrongWords) {
      if (!correct) {
        setWrongWords((prev) => (prev.some((w) => w.term === current.term) ? prev : [...prev, current]));
      } else if (quiz.source === "wrong") {
        // Yanlışlar testinde bilinen kelime tekrar listesinden çıkar
        setWrongWords((prev) => prev.filter((w) => w.term !== current.term));
      }
    }
    advanceRef.current = setTimeout(() => (isLast ? finish() : next()), correct ? 900 : 1900);
  }, [mode, quiz.picked, quiz.source, current, setWrongWords, isLast, finish, next]);

  // Klavye: 1-4 / A-D cevap, Enter sonraki
  useEffect(() => {
    if (mode !== "test") return undefined;
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toUpperCase();
      const idx = "1234".indexOf(k) >= 0 ? "1234".indexOf(k) : KEYS.indexOf(k);
      if (idx >= 0 && quiz.options[idx] && !quiz.picked) {
        e.preventDefault();
        answer(quiz.options[idx]);
      } else if (e.key === "Enter" && quiz.picked) {
        e.preventDefault();
        if (isLast) finish(); else next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, quiz.options, quiz.picked, answer, isLast, finish, next]);

  /* ---------- Kurulum ---------- */
  if (mode === "setup") {
    return (
      <div className="sec-page sec-page--narrow">
        <SecHeader eyebrow="Test" icon="test" title="Kendini dene" sub="Dört şıklı sorularla neyi bildiğini gör. Bilemediklerin otomatik olarak tekrar listene eklenir." />
        <section className="sec-card sec-setup">
          <div className="sec-field">
            <span className="sec-label">Kelimeler</span>
            <Chips options={sourceOptions} value={source} onChange={setSource} label="Kelime kaynağı" />
          </div>
          <div className="sec-field">
            <span className="sec-label">Soru sayısı</span>
            <Chips
              options={COUNTS.map((n) => ({ value: n, label: String(n), disabled: n > pool.length && n !== COUNTS[0] }))}
              value={count}
              onChange={setCount}
              label="Soru sayısı"
            />
            {pool.length > 0 && pool.length < count && (
              <p className="sec-note">Bu kaynakta {pool.length} kelime var; test {pool.length} soru olacak.</p>
            )}
          </div>
          <div className="sec-field">
            <span className="sec-label">Yön</span>
            <div className="sec-dir">
              {[
                { value: "EN-TR", from: "EN", to: "TR", text: "İngilizce kelime, Türkçe anlamı seç" },
                { value: "TR-EN", from: "TR", to: "EN", text: "Türkçe anlam, İngilizce kelimeyi seç" },
              ].map((d) => (
                <button
                  key={d.value}
                  type="button"
                  className={`sec-dir-btn${direction === d.value ? " is-on" : ""}`}
                  aria-pressed={direction === d.value}
                  onClick={() => setDirection(d.value)}
                >
                  <strong>{d.from} <Icon name="arrowRight" size={14} /> {d.to}</strong>
                  <span>{d.text}</span>
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="sec-btn sec-btn--primary sec-btn--block sec-btn--lg" onClick={start} disabled={pool.length < 1}>
            <Icon name="play" size={18} /> Testi başlat
            {pool.length > 0 && <span className="sec-btn-note">{Math.max(minCount, realCount)} soru</span>}
          </button>
          <ul className="sec-facts">
            <li><Icon name="check" size={15} /> 4 şık, süre sınırı yok</li>
            <li><Icon name="bolt" size={15} /> Klavyede 1–4 ile cevapla</li>
            <li><Icon name="repeat" size={15} /> Yanlışlar tekrar listene eklenir</li>
          </ul>
        </section>
      </div>
    );
  }

  /* ---------- Soru ---------- */
  if (mode === "test" && current) {
    const asked = direction === "EN-TR" ? current.term : current.meaning;
    const done = quiz.results.length;
    const correctSoFar = quiz.results.filter((r) => r.correct).length;
    const last = quiz.results[quiz.results.length - 1];
    return (
      <div className="sec-page sec-page--narrow">
        <div className="sec-quiz-top">
          <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={() => (done ? finish() : setMode("setup"))}>
            <Icon name="close" size={15} /> {done ? "Bitir" : "Vazgeç"}
          </button>
          <span className="sec-quiz-count">Soru <b>{quiz.index + 1}</b> / {quiz.words.length}</span>
          <span className="sec-quiz-score"><Icon name="check" size={15} /> {correctSoFar}</span>
        </div>
        <div className="sec-progress" role="progressbar" aria-valuemin={0} aria-valuemax={quiz.words.length} aria-valuenow={done}>
          <span style={{ width: `${(done / quiz.words.length) * 100}%` }} />
        </div>

        <section className="sec-card sec-question" aria-live="polite">
          <span className="sec-question-lang">{direction === "EN-TR" ? "İngilizce" : "Türkçe"}{current.level ? ` · ${current.level}` : ""}</span>
          <h2 lang={direction === "EN-TR" ? "en" : "tr"}>{asked}</h2>
          <p>{direction === "EN-TR" ? "Türkçe anlamı hangisi?" : "İngilizcesi hangisi?"}</p>
          {direction === "EN-TR" && speakWord && (
            <button type="button" className="sec-icon-btn sec-question-speak" onClick={() => speakWord(current)} aria-label="Telaffuzu dinle">
              <Icon name="volume" size={18} />
            </button>
          )}
        </section>

        <div className="sec-options">
          {quiz.options.map((opt, i) => {
            const text = direction === "EN-TR" ? opt.meaning : opt.term;
            let state = "";
            if (quiz.picked) {
              if (opt.term === current.term) state = " is-correct";
              else if (opt.term === quiz.picked.term) state = " is-wrong";
              else state = " is-dim";
            }
            return (
              <button key={opt.term} type="button" className={`sec-option${state}`} onClick={() => answer(opt)} disabled={!!quiz.picked}>
                <kbd>{KEYS[i]}</kbd>
                <span lang={direction === "EN-TR" ? "tr" : "en"}>{text}</span>
                {state === " is-correct" && <Icon name="checkCircle" size={18} />}
              </button>
            );
          })}
        </div>

        {quiz.picked && last && (
          <div className={`sec-verdict ${last.correct ? "is-good" : "is-bad"}`}>
            <span>
              {last.correct
                ? "Doğru."
                : <>Doğrusu: <b lang={direction === "EN-TR" ? "tr" : "en"}>{direction === "EN-TR" ? current.meaning : current.term}</b></>}
            </span>
            <button type="button" className="sec-btn sec-btn--small" onClick={isLast ? finish : next}>
              {isLast ? "Sonuçlar" : "Sonraki"} <Icon name="arrowRight" size={15} />
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ---------- Sonuç ---------- */
  const sum = testSummary(quiz.results);
  const line = resultLine(sum.percent);
  const wrongs = quiz.results.filter((r) => !r.correct);
  const ring = 2 * Math.PI * 52;
  return (
    <div className="sec-page sec-page--narrow">
      <section className="sec-card sec-result">
        <div className="sec-ring" style={{ "--p": sum.percent }}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" className="sec-ring-track" />
            <circle cx="60" cy="60" r="52" className="sec-ring-fill" strokeDasharray={ring} strokeDashoffset={ring * (1 - sum.percent / 100)} />
          </svg>
          <div className="sec-ring-text">
            <strong>%{sum.percent}</strong>
            <span>{sum.correct}/{sum.total}</span>
          </div>
        </div>
        <h2>{line.title}</h2>
        <p className="sec-muted">{line.text}</p>
        <dl className="sec-stats">
          <div><dt>Doğru</dt><dd className="is-good">{sum.correct}</dd></div>
          <div><dt>Yanlış</dt><dd className="is-bad">{sum.wrong}</dd></div>
          <div><dt>En uzun seri</dt><dd>{sum.bestStreak}</dd></div>
          <div><dt>Süre</dt><dd>{formatDuration(quiz.endedAt - quiz.startedAt)}</dd></div>
        </dl>
        <div className="sec-actions">
          {wrongs.length > 0 && (
            <button type="button" className="sec-btn sec-btn--primary" onClick={() => begin(wrongs.map((r) => r.word), quiz.source)}>
              <Icon name="repeat" size={16} /> Yanlışları tekrar dene
            </button>
          )}
          <button type="button" className={`sec-btn${wrongs.length ? "" : " sec-btn--primary"}`} onClick={() => setMode("setup")}>
            <Icon name="test" size={16} /> Yeni test
          </button>
          <button type="button" className="sec-btn sec-btn--ghost" onClick={() => setCurrentView("practice")}>Çalışmaya dön</button>
        </div>
      </section>

      {wrongs.length > 0 ? (
        <section className="sec-card">
          <h3 className="sec-card-title"><Icon name="repeat" size={16} /> Tekrar edilecekler</h3>
          <ul className="sec-review">
            {wrongs.map((r) => (
              <li key={r.word.term}>
                <div>
                  <strong lang="en">{r.word.term}</strong>
                  <span>{r.word.meaning}</span>
                  <small>Senin cevabın: {direction === "EN-TR" ? r.selected.meaning : r.selected.term}</small>
                </div>
                {speakWord && (
                  <button type="button" className="sec-icon-btn" onClick={() => speakWord(r.word)} aria-label={`${r.word.term} telaffuz`}>
                    <Icon name="volume" size={17} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        sum.total > 0 && <EmptyState icon="trophy" title="Hiç yanlış yok" text="Bu turdaki bütün kelimeleri bildin." />
      )}
    </div>
  );
}
