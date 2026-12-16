import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import VoiceSettings from "./VoiceSettings";
import {
  WOTD_ENTRIES,
  istanbulDateKey,
  entryForDate,
  entryBySlug,
  pastEntries,
  publishedEntries,
  lastAppearance,
  formatTrDate,
  wotdSlug,
} from "../utils/wordOfTheDay";
import "./WordOfTheDayView.css";

// Seçeneklerin sırası her kelimede farklı ama her açılışta aynı olsun.
function seededOrder(seed, n) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i -= 1) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

function MiniQuiz({ entry }) {
  const order = useMemo(() => seededOrder(entry.term, entry.q.o.length), [entry]);
  const [picked, setPicked] = useState(null);
  const answered = picked !== null;
  const correct = picked === entry.q.a;
  const [before, after] = entry.q.s.split("____");

  return (
    <section className="wotd-section wotd-quiz" aria-labelledby="wotd-quiz-title">
      <h2 id="wotd-quiz-title" className="wotd-h2"><Icon name="test" size={16} /> Mini soru</h2>
      <p className="wotd-quiz-q">
        {before}
        <span className={`wotd-blank ${answered ? (correct ? "is-good" : "is-bad") : ""}`}>
          {answered ? entry.q.o[entry.q.a] : "______"}
        </span>
        {after}
      </p>
      <div className="wotd-quiz-opts" role="group" aria-label="Seçenekler">
        {order.map((i, pos) => {
          const isAnswer = i === entry.q.a;
          const state = !answered ? "" : isAnswer ? "is-good" : picked === i ? "is-bad" : "is-dim";
          return (
            <button key={entry.q.o[i]} type="button" className={`wotd-opt ${state}`} disabled={answered} onClick={() => setPicked(i)}>
              <span className="wotd-opt-key">{"ABCD"[pos]}</span>
              {entry.q.o[i]}
              {answered && isAnswer ? <Icon name="check" size={16} /> : null}
              {answered && picked === i && !isAnswer ? <Icon name="x" size={16} /> : null}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`wotd-quiz-result ${correct ? "is-good" : "is-bad"}`} role="status">
          <strong>{correct ? "Doğru!" : "Bu sefer olmadı."}</strong> {entry.q.why}
          {!correct && (
            <button type="button" className="wotd-link" onClick={() => setPicked(null)}>Tekrar dene</button>
          )}
        </div>
      )}
    </section>
  );
}

/** Günün Kelimesi sayfası: /gunun-kelimesi (bugün) ve /gunun-kelimesi/<kelime>. */
export default function WordOfTheDayView({ slug, onSelectSlug, speakWord, setCurrentView }) {
  const todayKey = istanbulDateKey();
  const todayEntry = entryForDate(todayKey);
  const entry = (slug && entryBySlug(slug)) || todayEntry;
  const isToday = entry === todayEntry;
  const shownDate = isToday ? todayKey : lastAppearance(entry.term, todayKey);

  const recent = useMemo(() => pastEntries(todayKey, 10), [todayKey]);
  const archive = useMemo(
    () => publishedEntries(todayKey).slice().sort((a, b) => a.term.localeCompare(b.term, "en")),
    [todayKey]
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [entry]);

  const open = (term) => onSelectSlug(wotdSlug(term));
  const speak = () => speakWord?.({ term: entry.term });

  return (
    <div className="wotd-page">
      <div className="wotd-main">
        <article className="wotd-hero">
          <div className="wotd-hero-top">
            <span className="wotd-eyebrow">
              <Icon name="calendar" size={14} />
              {isToday ? "Günün kelimesi" : "Günün kelimesi arşivi"}
              {shownDate ? <span className="wotd-date"> · {formatTrDate(shownDate)}</span> : null}
            </span>
            {!isToday && (
              <button type="button" className="wotd-link" onClick={() => onSelectSlug(null)}>
                Bugünün kelimesine dön <Icon name="arrowRight" size={14} />
              </button>
            )}
          </div>

          <div className="wotd-term-row">
            <h1 className="wotd-term">{entry.term}</h1>
            <button type="button" className="wotd-iconbtn" onClick={speak} aria-label={`${entry.term} kelimesini dinle`} title="Dinle">
              <Icon name="volume" size={20} />
            </button>
            <VoiceSettings label="Aksan" className="wotd-voice" />
          </div>
          <div className="wotd-tags">
            <span className="wotd-ipa">{entry.ipa}</span>
            <span className="wotd-tag">{entry.pos}</span>
            <span className="wotd-tag wotd-tag--brand">{entry.level}</span>
            <span className="wotd-tag">YDT</span>
          </div>

          <p className="wotd-tr">{entry.tr}</p>
          <p className="wotd-def"><span>İngilizce tanım:</span> {entry.def}</p>
        </article>

        <section className="wotd-section" aria-labelledby="wotd-ex-title">
          <h2 id="wotd-ex-title" className="wotd-h2"><Icon name="quote" size={16} /> Örnek cümleler</h2>
          <ol className="wotd-examples">
            {entry.ex.map(([en, tr]) => (
              <li key={en}>
                <p className="wotd-ex-en">{en}</p>
                <p className="wotd-ex-tr">{tr}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="wotd-grid">
          <section className="wotd-section" aria-labelledby="wotd-col-title">
            <h2 id="wotd-col-title" className="wotd-h2"><Icon name="link" size={16} /> Sık kullanılan kalıplar</h2>
            <div className="wotd-chips">
              {entry.col.map((c) => <span key={c}>{c}</span>)}
            </div>
          </section>

          <section className="wotd-section" aria-labelledby="wotd-syn-title">
            <h2 id="wotd-syn-title" className="wotd-h2"><Icon name="repeat" size={16} /> Eş ve zıt anlamlılar</h2>
            <dl className="wotd-syn">
              <dt>Eş anlamlı</dt>
              <dd>{entry.syn.join(", ")}</dd>
              {entry.ant?.length ? (
                <>
                  <dt>Zıt anlamlı</dt>
                  <dd>{entry.ant.join(", ")}</dd>
                </>
              ) : null}
            </dl>
          </section>
        </div>

        {entry.fam?.length ? (
          <section className="wotd-section" aria-labelledby="wotd-fam-title">
            <h2 id="wotd-fam-title" className="wotd-h2"><Icon name="layers" size={16} /> Kelime ailesi</h2>
            <ul className="wotd-family">
              {entry.fam.map(([w, pos, tr]) => (
                <li key={w + pos}>
                  <strong>{w}</strong>
                  <span className="wotd-tag">{pos}</span>
                  <span className="wotd-family-tr">{tr}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="wotd-grid">
          <section className="wotd-section wotd-note" aria-labelledby="wotd-tip-title">
            <h2 id="wotd-tip-title" className="wotd-h2"><Icon name="bulb" size={16} /> Akılda tutma ipucu</h2>
            <p>{entry.tip}</p>
          </section>
          <section className="wotd-section wotd-note" aria-labelledby="wotd-exam-title">
            <h2 id="wotd-exam-title" className="wotd-h2"><Icon name="target" size={16} /> YDT notu</h2>
            <p>{entry.exam}</p>
          </section>
        </div>

        <MiniQuiz key={entry.term} entry={entry} />

        <div className="wotd-cta">
          <div>
            <strong>Bu kelimeyi pekiştir</strong>
            <span>Kart çalışmasıyla benzer YDT kelimelerini tekrar et.</span>
          </div>
          <button type="button" className="wotd-btn" onClick={() => setCurrentView("practice")}>
            Çalışmaya başla <Icon name="arrowRight" size={16} />
          </button>
        </div>
      </div>

      <aside className="wotd-side" aria-label="Önceki günlerin kelimeleri">
        <section className="wotd-side-card">
          <h2 className="wotd-side-title">Son günler</h2>
          {recent.length === 0 ? (
            <p className="wotd-side-empty">Arşiv yarından itibaren dolmaya başlayacak. Her gün yeni bir kelime eklenir.</p>
          ) : (
            <ul className="wotd-recent">
              {recent.map(({ date, entry: e }) => (
                <li key={date}>
                  <button type="button" className={e === entry ? "is-on" : ""} onClick={() => open(e.term)}>
                    <span className="wotd-recent-word">{e.term}</span>
                    <span className="wotd-recent-date">{formatTrDate(date, { weekday: false, year: false })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {archive.length > 1 && (
          <section className="wotd-side-card">
            <h2 className="wotd-side-title">Tüm kelimeler <span>{archive.length} / {WOTD_ENTRIES.length}</span></h2>
            <div className="wotd-archive">
              {archive.map((e) => (
                <button key={e.term} type="button" className={e === entry ? "is-on" : ""} onClick={() => open(e.term)}>
                  {e.term}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="wotd-side-card wotd-side-how">
          <h2 className="wotd-side-title">Nasıl seçiliyor?</h2>
          <p>Kelimeler YDT ve YDS sınavlarında sık çıkan akademik kelimeler arasından elle seçilir. Her gün Türkiye saatiyle gece yarısı yeni kelime gelir.</p>
        </section>
      </aside>
    </div>
  );
}
