import React, { memo } from 'react';
import Icon from './Icon';
import './answerFx.css';

const FX_ICON = { known: 'checkCircle', unknown: 'repeat', combo: 'flame', goal: 'trophy' };

const Flashcard = memo(({
  word,
  isFlipped,
  flipCard,
  showHint,
  setShowHint,
  showExample,
  setShowExample,
  feedback,
  feedbackMessage,
  favorites,
  toggleFavorite,
  speakWord
}) => {
  const isFavorite = (favorites || []).some(w => w.term === word.term);
  const termLen = (word.term || "").length;
  const termSize = termLen > 18 ? "is-xlong" : termLen > 12 ? "is-long" : "";
  const meaningSize = (word.meaning || "").length > 45 ? "is-long" : "";
  // Cevap geri bildirimi: ton (known / unknown / combo / goal), başlık ve kısa açıklama
  const fxTone = feedback ? (feedback.tone || (feedback.type === 'correct' ? 'known' : 'unknown')) : null;
  const fxTitle = feedback ? (feedback.title || feedbackMessage) : '';

  return (
    <div className="flashcard-container">
      {/*
        key={word.term}: her yeni kelimede kart sıfırdan, ön yüzü açık olarak
        oluşturulur. Böylece önceki kart çevrilmişken geçildiğinde "geri dönme"
        animasyonu oynamaz ve yeni kelimenin Türkçe anlamı bir an bile görünmez.
      */}
      <div
        key={word.term}
        className={`flashcard ${fxTone ? `is-answered is-${fxTone}` : ''}`}
        onClick={flipCard}
        role="button"
        tabIndex={0}
        aria-pressed={isFlipped}
        aria-label={isFlipped ? `${word.term}: ${word.meaning}` : `${word.term} — anlamı görmek için çevir`}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipCard(); }
        }}
      >
        <div className={`card-inner ${isFlipped ? 'flipped' : ''}`}>
          <div className="card-front" aria-hidden={isFlipped}>
            <div className="flashcard-badges">
              <span className="flashcard-level">{word.level || "?"}</span>
              {word.ydt && <span className="flashcard-ydt">YDT</span>}
            </div>

            <div className="flashcard-actions">
              <button
                type="button"
                className="flashcard-speak-btn"
                onClick={(e) => { e.stopPropagation(); speakWord(word); }}
                title="Telaffuz"
                aria-label="Telaffuz"
              >
                <Icon name="volume" size={18} />
              </button>
              <button
                type="button"
                className={`flashcard-fav-btn ${isFavorite ? 'is-fav' : ''}`}
                onClick={(e) => { e.stopPropagation(); toggleFavorite(word); }}
                title={isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
                aria-label={isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
              >
                <Icon name="star" size={18} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
            </div>

            <h2 className={`flashcard-term ${termSize}`}>{word.term}</h2>
            <p className="hint-text"><Icon name="flip" size={14} /> Anlamını görmek için dokun</p>
          </div>

          <div className="card-back" aria-hidden={!isFlipped}>
            <span className="flashcard-back-label">Türkçe anlamı</span>
            <h3 className={`flashcard-meaning ${meaningSize}`}>{word.meaning}</h3>
            <span className="flashcard-back-term">{word.term}</span>
          </div>
        </div>
        {feedback && (
          <div key={feedback.id} className={`answer-fx answer-fx--${fxTone}`} role="status" aria-live="polite">
            <span className="answer-fx-badge">
              <Icon name={FX_ICON[fxTone] || 'check'} size={fxTone === 'known' || fxTone === 'unknown' ? 26 : 28} />
            </span>
            <span className="answer-fx-text">
              <strong>{fxTitle}</strong>
              {feedback.detail ? <small>{feedback.detail}</small> : null}
            </span>
          </div>
        )}
      </div>

      <div className="extra-info-buttons">
        <button
          type="button"
          className={`info-btn ${showHint ? 'active' : ''}`}
          onClick={(e) => { e.stopPropagation(); setShowHint(!showHint); }}
        >
          <Icon name="bulb" size={16} /> İpucu
        </button>
        <button
          type="button"
          className={`info-btn ${showExample ? 'active' : ''}`}
          onClick={(e) => { e.stopPropagation(); setShowExample(!showExample); }}
        >
          <Icon name="quote" size={16} /> Örnek cümle
        </button>
      </div>

      {(showHint || showExample) && (
        <div className="extra-info-display">
          {showHint && (
            <div className="info-section hint-section">
              <strong>İpucu:</strong> {word.hint}
            </div>
          )}
          {showExample && (
            <div className="info-section example-section">
              <strong>Örnek:</strong> {word.example}
            </div>
          )}
        </div>
      )}

    </div>
  );
});

export default Flashcard;
