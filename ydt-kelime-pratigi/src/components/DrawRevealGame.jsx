import React, { useState, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { apiUrl } from '../utils/apiUrl';
import Icon from './Icon';
import { SecHeader } from './sections/SecParts';
import { isFavorite } from '../utils/favorites';
import './sections/sections.css';

// 400px thumbnails — hızlı yükleme, yeterli kalite
const FAMOUS_PAINTINGS = [
  { id: 1, title: "Mona Lisa", artist: "Leonardo da Vinci", url: "https://images.unsplash.com/photo-1544731612-de7f96afe55f?q=80&w=600&auto=format&fit=crop" },
  { id: 2, title: "Starry Night", artist: "Vincent van Gogh", url: "https://images.unsplash.com/photo-1541963463532-d68292c34b19?q=80&w=600&auto=format&fit=crop" },
  { id: 3, title: "Girl with a Pearl Earring", artist: "Johannes Vermeer", url: "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?q=80&w=600&auto=format&fit=crop" },
  { id: 4, title: "The Scream", artist: "Edvard Munch", url: "https://images.unsplash.com/photo-1582531393041-37059c9966ca?q=80&w=600&auto=format&fit=crop" },
  { id: 5, title: "The Kiss", artist: "Gustav Klimt", url: "https://images.unsplash.com/photo-1576016770956-debb63d910af?q=80&w=600&auto=format&fit=crop" },
  { id: 6, title: "American Gothic", artist: "Grant Wood", url: "https://images.unsplash.com/photo-1577083552431-6e5fd01aa342?q=80&w=600&auto=format&fit=crop" },
  { id: 7, title: "The Great Wave", artist: "Hokusai", url: "https://images.unsplash.com/photo-1580136608079-72029d0de130?q=80&w=600&auto=format&fit=crop" },
  { id: 8, title: "Persistence of Memory", artist: "Salvador Dalí", url: "https://images.unsplash.com/photo-1543857778-c4a1a3e0b2eb?q=80&w=600&auto=format&fit=crop" },
  { id: 9, title: "Sunflowers", artist: "Vincent van Gogh", url: "https://images.unsplash.com/photo-1594122230689-45899d9e6f69?q=80&w=600&auto=format&fit=crop" },
  { id: 10, title: "Cafe Terrace at Night", artist: "Vincent van Gogh", url: "https://images.unsplash.com/photo-1578301978018-3005759f48f7?q=80&w=600&auto=format&fit=crop" },
  { id: 11, title: "Impression, Sunrise", artist: "Claude Monet", url: "https://images.unsplash.com/photo-1554188248-986adbb73be4?q=80&w=600&auto=format&fit=crop" },
  { id: 12, title: "A Sunday Afternoon", artist: "Georges Seurat", url: "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=600&auto=format&fit=crop" },
  { id: 13, title: "The School of Athens", artist: "Raphael", url: "https://images.unsplash.com/photo-1584727638096-042c4530faee?q=80&w=600&auto=format&fit=crop" },
  { id: 14, title: "The Wanderer", artist: "Caspar David Friedrich", url: "https://images.unsplash.com/photo-1605721911519-3dfeb3be25e7?q=80&w=600&auto=format&fit=crop" },
  { id: 15, title: "Napoleon Crossing the Alps", artist: "Jacques-Louis David", url: "https://images.unsplash.com/photo-1576016770176-7876378e9067?q=80&w=600&auto=format&fit=crop" },
  { id: 16, title: "Flaming June", artist: "Frederic Leighton", url: "https://images.unsplash.com/photo-1578301978693-85fa9c0320b9?q=80&w=600&auto=format&fit=crop" },
  { id: 17, title: "Arrangement in Grey and Black", artist: "James McNeill Whistler", url: "https://images.unsplash.com/photo-1579762715118-a6f1d4b934f1?q=80&w=600&auto=format&fit=crop" },
  { id: 18, title: "The Swing", artist: "Jean-Honoré Fragonard", url: "https://images.unsplash.com/photo-1582201942988-13e60e4556ee?q=80&w=600&auto=format&fit=crop" },
  { id: 19, title: "Las Meninas", artist: "Diego Velázquez", url: "https://images.unsplash.com/photo-1533158326339-7f3cf2404354?q=80&w=600&auto=format&fit=crop" },
  { id: 20, title: "Liberty Leading the People", artist: "Eugène Delacroix", url: "https://images.unsplash.com/photo-1549490349-8643362247b5?q=80&w=600&auto=format&fit=crop" }
];

// Tüm resimleri browser cache'ine preload eden singleton (component dışında — sadece 1 kez)
const preloadCache = new Map(); // url → 'loading' | 'done' | 'error'

function preloadAll() {
  FAMOUS_PAINTINGS.forEach(p => {
    if (preloadCache.has(p.url)) return;
    preloadCache.set(p.url, 'loading');
    const img = new window.Image();
    img.onload = () => preloadCache.set(p.url, 'done');
    img.onerror = () => preloadCache.set(p.url, 'error');
    img.src = p.url;
  });
}

// Sayfanın en başında preload'u hemen başlat
preloadAll();

const DrawRevealGame = ({ words, user, onUpdateStats, speakWord, favorites = [], toggleFavorite, playSound }) => {
  const [currentPainting, setCurrentPainting] = useState(null);
  const [lastPaintingId, setLastPaintingId] = useState(null);
  const [revealedTiles, setRevealedTiles] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [options, setOptions] = useState([]);
  const [gameState, setGameState] = useState('menu');
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(0);
  // imgLoaded: cache'de varsa hemen true
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const gridSize = 3;
  const totalTiles = gridSize * gridSize;
  const getFallback = (id) => `https://picsum.photos/seed/art${id}/600/600`;

  const generateNextQuestion = useCallback(() => {
    if (words.length < 4) return;
    const randomIndex = Math.floor(Math.random() * words.length);
    const correctWord = words[randomIndex];
    let otherOptions = [];
    const pool = [...words];
    pool.splice(randomIndex, 1);
    while (otherOptions.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      otherOptions.push(pool.splice(idx, 1)[0]);
    }
    const allOptions = [correctWord, ...otherOptions].sort(() => Math.random() - 0.5);
    setCurrentQuestion(correctWord);
    setOptions(allOptions);
  }, [words]);

  const startNewGame = useCallback(() => {
    let available = FAMOUS_PAINTINGS;
    if (lastPaintingId && available.length > 1) {
      available = available.filter(p => p.id !== lastPaintingId);
    }
    const painting = available[Math.floor(Math.random() * available.length)];

    // Cache'te varsa zaten yüklü → anında göster
    const alreadyCached = preloadCache.get(painting.url) === 'done';
    setImgLoaded(alreadyCached);
    setImgError(false);

    setCurrentPainting(painting);
    setLastPaintingId(painting.id);
    setRevealedTiles([]);
    setScore(0);
    setGameState('playing');
    generateNextQuestion();
  }, [words, lastPaintingId, generateNextQuestion]);

  const handleAnswer = (selectedWord) => {
    if (gameState !== 'playing' || feedback) return;
    const isCorrect = selectedWord.term === currentQuestion.term;

    if (isCorrect) {
      if (playSound) playSound('correct');
      setFeedback({ type: 'correct', message: 'Doğru. Bir parça daha açıldı.', picked: selectedWord.term });
      setScore(prev => prev + 10);
      const newRevealed = [...revealedTiles, revealedTiles.length];
      setRevealedTiles(newRevealed);
      if (newRevealed.length === totalTiles) {
        setTimeout(() => {
          setGameState('finished');
          confetti({
            particleCount: 150,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#FF9F1C', '#FFB300', '#FFFFFF']
          });
          awardPainterBadge();
        }, 1000);
      }
    } else {
      if (playSound) playSound('wrong');
      setFeedback({ type: 'wrong', message: `Doğrusu: ${currentQuestion.meaning}`, picked: selectedWord.term });
    }

    if (onUpdateStats) onUpdateStats(isCorrect, currentQuestion.term);

    setTimeout(() => {
      setFeedback(null);
      if (revealedTiles.length + (isCorrect ? 1 : 0) < totalTiles) {
        generateNextQuestion();
      }
    }, 1500);
  };

  const awardPainterBadge = async () => {
    if (!user?.token) return;
    try {
      await fetch(apiUrl('/api/profile/badge'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': user.token },
        body: JSON.stringify({ badgeId: 'painter' })
      });
    } catch (err) {
      console.error('Badge award error:', err);
    }
  };

  const progressBar = (done) => (
    <div className="sec-progress"><span style={{ width: `${(done / totalTiles) * 100}%` }} /></div>
  );
  const topBar = (done) => (
    <div className="sec-quiz-top sec-quiz-top--wide">
      <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={() => setGameState('menu')}>
        <Icon name="close" size={15} /> Bırak
      </button>
      <div className="sec-game-stats">
        <span><Icon name="star" size={15} /> {score}</span>
        <span><Icon name="grid" size={15} /> {done}/{totalTiles}</span>
      </div>
    </div>
  );

  // ── BAŞLANGIÇ ─────────────────────────────────────────────────────────────
  if (gameState === 'menu') {
    return (
      <div className="sec-page sec-page--narrow">
        <SecHeader eyebrow="Oyun" icon="palette" title="Resim bulmaca" sub="Her doğru cevap gizli tablonun bir parçasını açar. Dokuz parçayı aç, tabloyu ve ressamını keşfet." />
        <section className="sec-card sec-setup">
          <ul className="sec-facts">
            <li><Icon name="grid" size={15} /> 9 parça, her doğru cevap 1 parça</li>
            <li><Icon name="star" size={15} /> Doğru cevap başına 10 puan</li>
            <li><Icon name="trophy" size={15} /> Tabloyu tamamlayana Ressam rozeti</li>
          </ul>
          <button type="button" className="sec-btn sec-btn--primary sec-btn--block sec-btn--lg" onClick={startNewGame} disabled={words.length < 4}>
            <Icon name="play" size={18} /> Oyunu başlat
          </button>
        </section>
      </div>
    );
  }

  // ── BİTTİ ─────────────────────────────────────────────────────────────────
  if (gameState === 'finished' && currentPainting) {
    return (
      <div className="sec-page sec-page--narrow draw-reveal-game">
        {topBar(totalTiles)}
        {progressBar(totalTiles)}
        <section className="sec-card sec-result">
          <div className="dr-finished-image">
            <img
              src={imgError ? getFallback(currentPainting?.id || 1) : currentPainting.url}
              alt={`${currentPainting.title}, ${currentPainting.artist}`}
              onLoad={() => setImgLoaded(true)}
              onError={() => { setImgLoaded(true); setImgError(true); }}
            />
          </div>
          <h2>{currentPainting.title}</h2>
          <p className="sec-muted">{currentPainting.artist}</p>
          <dl className="sec-stats">
            <div><dt>Puan</dt><dd className="is-brand">{score}</dd></div>
            <div><dt>Açılan</dt><dd>{totalTiles}/{totalTiles}</dd></div>
          </dl>
          <div className="sec-actions">
            <button type="button" className="sec-btn sec-btn--primary" onClick={startNewGame}><Icon name="repeat" size={16} /> Yeni tablo</button>
            <button type="button" className="sec-btn sec-btn--ghost" onClick={() => setGameState('menu')}>Kapat</button>
          </div>
        </section>
      </div>
    );
  }

  // ── OYUN ──────────────────────────────────────────────────────────────────
  const isFav = currentQuestion ? isFavorite(favorites, currentQuestion) : false;
  return (
    <div className="sec-page sec-page--mid draw-reveal-game">
      {topBar(revealedTiles.length)}
      {progressBar(revealedTiles.length)}

      <div className="dr-layout">
        <div className="painting-canvas dr-canvas" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
          {currentPainting && (
            <img
              src={imgError ? getFallback(currentPainting?.id || 1) : currentPainting.url}
              alt=""
              className="painting-image"
              onLoad={() => setImgLoaded(true)}
              onError={() => { setImgLoaded(true); setImgError(true); }}
              crossOrigin="anonymous"
            />
          )}
          {!imgLoaded && (
            <div className="painting-loading">
              <div className="painting-spinner" />
              <span>Tablo yükleniyor…</span>
            </div>
          )}
          {Array.from({ length: totalTiles }).map((_, idx) => (
            <div key={idx} className={`painting-tile ${revealedTiles.includes(idx) ? 'revealed' : ''}`}>
              {!revealedTiles.includes(idx) && <div className="tile-placeholder">{idx + 1}</div>}
            </div>
          ))}
        </div>

        {currentQuestion && (
          <div className="dr-play">
            <section className="sec-card sec-question">
              <span className="sec-question-lang">İngilizce{currentQuestion.level ? ` · ${currentQuestion.level}` : ''}</span>
              <h2 lang="en">{currentQuestion.term}</h2>
              <p>Türkçe anlamı hangisi?</p>
              <div className="dr-q-actions">
                {speakWord && (
                  <button type="button" className="sec-icon-btn" onClick={() => speakWord(currentQuestion)} aria-label="Telaffuzu dinle">
                    <Icon name="volume" size={18} />
                  </button>
                )}
                {toggleFavorite && (
                  <button
                    type="button"
                    className={`sec-icon-btn sec-fav${isFav ? ' is-on' : ''}`}
                    onClick={() => toggleFavorite(currentQuestion)}
                    aria-pressed={isFav}
                    aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                  >
                    <Icon name="star" size={18} />
                  </button>
                )}
              </div>
            </section>

            <div className="sec-options dr-options">
              {options.map((opt, idx) => {
                let state = '';
                if (feedback) {
                  if (opt.term === currentQuestion.term) state = ' is-correct';
                  else if (opt.term === feedback.picked) state = ' is-wrong';
                  else state = ' is-dim';
                }
                return (
                  <button key={opt.term} type="button" className={`sec-option${state}`} onClick={() => handleAnswer(opt)} disabled={!!feedback}>
                    <kbd>{'ABCD'[idx]}</kbd>
                    <span>{opt.meaning}</span>
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div className={`sec-verdict ${feedback.type === 'correct' ? 'is-good' : 'is-bad'}`} role="status">
                <span>{feedback.message}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DrawRevealGame;
