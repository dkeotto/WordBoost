import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { apiUrl } from '../utils/apiUrl';
import Icon from './Icon';
import { Chips, SecHeader } from './sections/SecParts';
import PaintingCard from './collection/PaintingCard';
import { paintingPosition, paintingUrl, RARITIES } from '../constants/paintings';
import { DIFFICULTIES, PUZZLE_LEVELS, buildQuestion, guestPainting, nextOpenTiles, tileCount } from '../utils/puzzleRules';
import { loadPaintings } from '../utils/usePaintings';
import { readResponseJson } from '../utils/httpJson';
import { isFavorite } from '../utils/favorites';
import './sections/sections.css';

/** Kelime listesinde anlamlar karışık yazılmış; harf boyu doğru şıkkı ele vermesin. */
const capitalize = (text) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

const ANSWER_PAUSE = 1500;
const LAST_TILE_PAUSE = 1000;

const DrawRevealGame = ({ words, user, onUpdateStats, speakWord, favorites = [], toggleFavorite, playSound, onReward, onOpenCollection, onLogin }) => {
  const [difficulty, setDifficulty] = useState('easy');
  const [level, setLevel] = useState('ALL');
  const [currentPainting, setCurrentPainting] = useState(null);
  const [openTiles, setOpenTiles] = useState(0);
  const [question, setQuestion] = useState(null);
  const [gameState, setGameState] = useState('menu');
  const [feedback, setFeedback] = useState(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  /** null | 'guest' | 'saving' | 'error' | { copies } */
  const [reward, setReward] = useState(null);
  const [startError, setStartError] = useState('');
  const askedRef = useRef(new Set());
  const timerRef = useRef(null);
  const runRef = useRef(0);

  useEffect(() => () => { clearTimeout(timerRef.current); runRef.current += 1; }, []);

  const mode = DIFFICULTIES[difficulty];
  const totalTiles = tileCount(difficulty);
  // Kelime seviyesi yalnızca kolay modda seçilir; diğerlerinde bütün seviyeler sorulur.
  const pool = useMemo(
    () => (difficulty === 'easy' && level !== 'ALL' ? words.filter((w) => w.level === level) : words),
    [words, difficulty, level]
  );
  const currentQuestion = question?.word || null;
  const options = question?.options || [];

  const post = async (step) => {
    const res = await fetch(apiUrl(`/api/collection/${step}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: user.token },
      body: JSON.stringify({ difficulty }),
    });
    const data = await readResponseJson(res);
    if (!res.ok) throw new Error(data?.error || 'Bağlantı hatası');
    return data;
  };

  const askNext = () => {
    const q = buildQuestion(pool, askedRef.current);
    askedRef.current.add(q.word.term);
    setQuestion(q);
  };

  const backToMenu = () => {
    clearTimeout(timerRef.current);
    runRef.current += 1;
    setFeedback(null);
    setGameState('menu');
  };

  const startNewGame = async () => {
    if (gameState === 'starting') return;
    clearTimeout(timerRef.current);
    runRef.current += 1;
    const run = runRef.current;
    setStartError('');
    setGameState('starting');
    let painting = null;
    try {
      // Girişli oyuncuda tabloyu sunucu seçer
      if (user?.token) {
        const { painting: id } = await post('start');
        const find = (list) => list.find((p) => p.id === id);
        // Sayfa açıkken eklenmiş bir tabloysa liste yenilenir
        painting = find(await loadPaintings()) || find(await loadPaintings({ fresh: true }));
      } else {
        painting = guestPainting(difficulty, await loadPaintings());
      }
    } catch { /* aşağıda bildirilir */ }
    if (run !== runRef.current) return;
    if (!painting) {
      setStartError('Bulmaca başlatılamadı. Bağlantını kontrol edip tekrar dene.');
      setGameState('menu');
      return;
    }
    setImgLoaded(false);
    setImgError(false);
    setCurrentPainting(painting);
    setOpenTiles(0);
    setScore(0);
    setAnswered(0);
    setFeedback(null);
    setReward(null);
    askedRef.current = new Set();
    askNext();
    setGameState('playing');
  };

  const saveReward = async () => {
    if (!user?.token) { setReward('guest'); return; }
    const run = runRef.current;
    setReward('saving');
    try {
      const data = await post('finish');
      if (run === runRef.current) setReward({ copies: data.copies });
      onReward?.(data);
    } catch {
      if (run === runRef.current) setReward('error');
    }
  };

  const handleAnswer = (selectedWord) => {
    if (gameState !== 'playing' || feedback) return;
    const isCorrect = selectedWord.term === currentQuestion.term;
    const next = nextOpenTiles(openTiles, isCorrect, difficulty);
    const closed = openTiles - next;
    playSound?.(isCorrect ? 'correct' : 'wrong');
    setAnswered((n) => n + 1);
    setOpenTiles(next);
    if (isCorrect) setScore((n) => n + 10);
    setFeedback({
      type: isCorrect ? 'correct' : 'wrong',
      picked: selectedWord.term,
      message: isCorrect
        ? 'Doğru. Bir parça daha açıldı.'
        : `Doğrusu: ${currentQuestion.meaning}.${closed > 0 ? ` ${closed} parça kapandı.` : ''}`,
    });
    onUpdateStats?.(isCorrect, currentQuestion.term);

    const finished = next === totalTiles;
    timerRef.current = setTimeout(() => {
      setFeedback(null);
      if (!finished) { askNext(); return; }
      setGameState('finished');
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 }, colors: ['#FF9F1C', '#FFB300', '#FFFFFF'] });
      saveReward();
    }, finished ? LAST_TILE_PAUSE : ANSWER_PAUSE);
  };

  const progressBar = (done) => (
    <div className="sec-progress"><span style={{ width: `${(done / totalTiles) * 100}%` }} /></div>
  );
  const topBar = (done) => (
    <div className="sec-quiz-top sec-quiz-top--wide">
      <button type="button" className="sec-btn sec-btn--ghost sec-btn--small" onClick={backToMenu}>
        <Icon name="close" size={15} /> Bırak
      </button>
      <div className="sec-game-stats">
        <span>{mode.label}</span>
        <span><Icon name="star" size={15} /> {score}</span>
        <span><Icon name="grid" size={15} /> {done}/{totalTiles}</span>
      </div>
    </div>
  );

  // ── BAŞLANGIÇ ─────────────────────────────────────────────────────────────
  if (gameState === 'menu' || gameState === 'starting') {
    return (
      <div className="sec-page sec-page--narrow">
        <SecHeader
          eyebrow="Oyun"
          icon="palette"
          title="Resim bulmaca"
          sub="Her doğru cevap gizli tablonun bir parçasını açar. Tabloyu tamamla, koleksiyonuna kat."
          actions={onOpenCollection ? (
            <button type="button" className="sec-btn sec-btn--ghost" onClick={onOpenCollection}><Icon name="layers" size={16} /> Koleksiyonum</button>
          ) : null}
        />
        <section className="sec-card sec-setup">
          <div>
            <p className="art-field-label" id="dr-mode">Zorluk</p>
            <div className="art-modes" role="group" aria-labelledby="dr-mode">
              {Object.entries(DIFFICULTIES).map(([id, d]) => (
                <button key={id} type="button" className={`art-mode${difficulty === id ? ' is-on' : ''}`} aria-pressed={difficulty === id} onClick={() => setDifficulty(id)}>
                  <strong>{d.label}</strong>
                  <span>{tileCount(id)} parça, en az {tileCount(id)} soru</span>
                  <span>Yanlışta {d.penalty} parça kapanır</span>
                </button>
              ))}
            </div>
          </div>
          {difficulty === 'easy' ? (
            <div>
              <p className="art-field-label">Kelime seviyesi</p>
              <Chips label="Kelime seviyesi" value={level} onChange={setLevel} options={PUZZLE_LEVELS.map((v) => ({ value: v, label: v === 'ALL' ? 'Tümü' : v }))} />
            </div>
          ) : null}
          <div>
            <p className="art-field-label">Bu modda çıkma şansı</p>
            <div className="art-odds">
              {Object.entries(mode.odds).map(([id, pct]) => <span key={id} className={`is-${id}`}>{RARITIES[id].label} %{pct}</span>)}
            </div>
          </div>
          {!user?.token ? (
            <p className="art-note">Giriş yapmadan oynayabilirsin ama kazandığın tablo koleksiyonuna kaydedilmez.</p>
          ) : null}
          {startError ? <div className="sec-verdict is-bad" role="alert"><span>{startError}</span></div> : null}
          <button type="button" className="sec-btn sec-btn--primary sec-btn--block sec-btn--lg" onClick={startNewGame} disabled={pool.length < 4 || gameState === 'starting'}>
            <Icon name="play" size={18} /> {gameState === 'starting' ? 'Hazırlanıyor…' : 'Oyunu başlat'}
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
          <PaintingCard painting={currentPainting} copies={reward?.copies || 1} large />
          <p className="art-note" role="status">
            {reward === 'guest' ? 'Bu tabloyu saklamak için giriş yap; sonraki bulmacalardan kazandıkların kaydedilir.' : null}
            {reward === 'saving' ? 'Koleksiyonuna ekleniyor…' : null}
            {reward === 'error' ? 'Tablo koleksiyonuna eklenemedi.' : null}
            {reward?.copies === 1 ? 'Yeni tablo! Koleksiyonuna eklendi.' : null}
            {reward?.copies > 1 ? `Bu tablo sende vardı; artık ${reward.copies} tane.` : null}
          </p>
          <dl className="sec-stats">
            <div><dt>Puan</dt><dd className="is-brand">{score}</dd></div>
            <div><dt>Soru</dt><dd>{answered}</dd></div>
          </dl>
          <div className="sec-actions">
            {reward === 'error' ? <button type="button" className="sec-btn sec-btn--primary" onClick={saveReward}>Tekrar kaydet</button> : null}
            {reward === 'guest' && onLogin ? <button type="button" className="sec-btn" onClick={onLogin}><Icon name="login" size={16} /> Giriş yap</button> : null}
            <button type="button" className={`sec-btn${reward === 'error' ? '' : ' sec-btn--primary'}`} onClick={startNewGame} disabled={reward === 'saving'}><Icon name="repeat" size={16} /> Yeni tablo</button>
            {onOpenCollection && user?.token ? <button type="button" className="sec-btn" onClick={onOpenCollection}><Icon name="layers" size={16} /> Koleksiyonum</button> : null}
            <button type="button" className="sec-btn sec-btn--ghost" onClick={backToMenu}>Zorluğu değiştir</button>
          </div>
        </section>
      </div>
    );
  }

  // ── OYUN ──────────────────────────────────────────────────────────────────
  const isFav = currentQuestion ? isFavorite(favorites, currentQuestion) : false;
  return (
    <div className="sec-page sec-page--mid draw-reveal-game">
      {topBar(openTiles)}
      {progressBar(openTiles)}

      <div className="dr-layout">
        <div className={`painting-canvas dr-canvas is-${mode.grid}`} style={{ gridTemplateColumns: `repeat(${mode.grid}, 1fr)` }}>
          {currentPainting && !imgError && (
            <img
              src={paintingUrl(currentPainting)}
              alt=""
              className="painting-image"
              onLoad={() => setImgLoaded(true)}
              onError={() => { setImgLoaded(true); setImgError(true); }}
              style={{ objectPosition: paintingPosition(currentPainting) }}
            />
          )}
          {!imgLoaded && (
            <div className="painting-loading">
              <div className="painting-spinner" />
              <span>Tablo yükleniyor…</span>
            </div>
          )}
          {imgError && <div className="painting-loading"><span>Görsel açılamadı, bulmaca sürüyor</span></div>}
          {Array.from({ length: totalTiles }).map((_, idx) => (
            <div key={idx} className={`painting-tile ${idx < openTiles ? 'revealed' : ''}`}>
              {!idx < openTiles && <div className="tile-placeholder">{idx + 1}</div>}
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
                    <span>{capitalize(opt.meaning)}</span>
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
