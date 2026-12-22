import Icon from "./Icon";
import "./home/home.css";

/** Cevaplanmış kelimeye geri dönülünce tuşların neden kilitli olduğunu söyler. */
export default function AnswerLockNote({ known, inRoom = false, onContinue }) {
  return (
    <div className="answer-lock" role="status">
      <span className="answer-lock-text">
        <Icon name="lock" size={15} />
        {inRoom ? "Bu kelimeyi bu odada cevapladın" : "Bu kelimeyi bugün cevapladın"}: {known ? "Biliyorum" : "Bilmiyorum"}
      </span>
      {onContinue ? (
        <button type="button" className="home-textbtn" onClick={onContinue}>
          Sıradaki yeni kelime <Icon name="chevronRight" size={16} />
        </button>
      ) : null}
    </div>
  );
}
