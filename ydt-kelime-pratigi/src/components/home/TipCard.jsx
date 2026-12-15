import { useState } from "react";
import Icon from "../Icon";
import { LEARNING_TIPS } from "../../data/learningTips";

const KIND_LABEL = {
  confused: "Sık karıştırılanlar",
  tactic: "Sınav taktiği",
  root: "Kök ve ekler",
  fact: "Biliyor muydun?",
};

function startIndex() {
  // Her gün farklı bir karttan başlar.
  const day = Math.floor(Date.now() / 86400000);
  return day % LEARNING_TIPS.length;
}

/** "Biliyor muydun?" kartı: oklarla diğer kartlara geçilir. */
export default function TipCard() {
  const [i, setI] = useState(startIndex);
  const n = LEARNING_TIPS.length;
  const tip = LEARNING_TIPS[i];
  const dots = 5;
  const activeDot = i % dots;

  return (
    <section className="home-card tip-card" aria-live="polite" aria-label="Öğrenme ipucu">
      <span className="home-label">
        <Icon name="bulb" size={14} /> {KIND_LABEL[tip.kind] || "İpucu"}
      </span>
      <h3>{tip.title}</h3>
      <p>{tip.body}</p>
      <div className="tip-nav">
        <span className="tip-dots" aria-hidden="true">
          {Array.from({ length: dots }, (_, d) => (
            <i key={d} className={d === activeDot ? "is-on" : ""} />
          ))}
        </span>
        <span className="tip-arrows">
          <button type="button" className="home-iconbtn home-iconbtn--sm" onClick={() => setI((v) => (v - 1 + n) % n)} aria-label="Önceki ipucu">
            <Icon name="chevronLeft" size={16} />
          </button>
          <button type="button" className="home-iconbtn home-iconbtn--sm" onClick={() => setI((v) => (v + 1) % n)} aria-label="Sonraki ipucu">
            <Icon name="chevronRight" size={16} />
          </button>
        </span>
      </div>
    </section>
  );
}
