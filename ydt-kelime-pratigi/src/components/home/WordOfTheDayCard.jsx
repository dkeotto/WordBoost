import { useMemo } from "react";
import Icon from "../Icon";
import { istanbulDateKey, entryForDate, formatTrDate } from "../../utils/wordOfTheDay";

/** Ana ekranın sağ sütunundaki Günün Kelimesi kartı. */
export default function WordOfTheDayCard({ onOpen, speak }) {
  const todayKey = istanbulDateKey();
  const entry = useMemo(() => entryForDate(todayKey), [todayKey]);
  const [en, tr] = entry.ex[0];

  return (
    <section className="home-card wotd-card" aria-labelledby="wotd-card-title">
      <div className="wotd-card-head">
        <span className="home-label">
          <Icon name="calendar" size={14} /> Günün kelimesi
        </span>
        <span className="wotd-card-date">{formatTrDate(todayKey, { weekday: false, year: false })}</span>
      </div>

      <div className="wotd-card-word">
        <h2 id="wotd-card-title">{entry.term}</h2>
        {speak ? (
          <button type="button" className="home-iconbtn home-iconbtn--sm" onClick={() => speak({ term: entry.term })} aria-label={`${entry.term} kelimesini dinle`} title="Dinle">
            <Icon name="volume" size={16} />
          </button>
        ) : null}
      </div>
      <div className="wotd-card-meta">
        <span className="wotd-ipa">{entry.ipa.split(" · ")[0]}</span>
        <span className="home-tag">{entry.pos}</span>
        <span className="home-tag home-tag--brand">{entry.level}</span>
      </div>

      <p className="wotd-card-tr">{entry.tr}</p>

      <blockquote className="wotd-quote">
        <p>{en}</p>
        <p>{tr}</p>
      </blockquote>

      <div className="wotd-colls" aria-label="Sık kullanılan kalıplar">
        {entry.col.slice(0, 3).map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>

      <button type="button" className="wotd-card-more" onClick={onOpen}>
        Örnekler, ipuçları ve mini soru
        <Icon name="arrowRight" size={16} />
      </button>
    </section>
  );
}
