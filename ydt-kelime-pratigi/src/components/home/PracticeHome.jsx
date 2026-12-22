import { useEffect, useMemo, useRef } from "react";
import Flashcard from "../Flashcard";
import Icon from "../Icon";
import WordOfTheDayCard from "./WordOfTheDayCard";
import DailyGoalCard from "./DailyGoalCard";
import TipCard from "./TipCard";
import VoiceSettings from "../VoiceSettings";
import AnswerLockNote from "../AnswerLockNote";
import { lastSevenDays, readDailyGoal } from "./homeData";
import "./home.css";

const SEGMENTS = [
  { value: "ALL", label: "Tümü" },
  { value: "YDT", label: "YDT" },
  { value: "A1-A2", label: "A1–A2" },
  { value: "B1-B2", label: "B1–B2" },
  { value: "C1-C2", label: "C1–C2" },
];

const OTHER_LEVELS = [
  { value: "B1-C2", label: "B1–C2" },
  { value: "A1", label: "Sadece A1" },
  { value: "A2", label: "Sadece A2" },
  { value: "B1", label: "Sadece B1" },
  { value: "B2", label: "Sadece B2" },
  { value: "C1", label: "Sadece C1" },
  { value: "C2", label: "Sadece C2" },
];

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Tek kişilik çalışma ekranı: kart + sağ sütunda Günün Kelimesi, hedef ve ipuçları. */
export default function PracticeHome({
  stats,
  currentWordIndex,
  practiceWords,
  currentWord,
  handleAnswer,
  locked,
  goToOpenWord,
  buttonCooldown,
  prevWord,
  nextWord,
  resetStats,
  practiceLevel,
  setPracticeLevel,
  isFlipped,
  flipCard,
  showHint,
  setShowHint,
  showExample,
  setShowExample,
  feedback,
  feedbackMessage,
  combo = 0,
  favorites,
  toggleFavorite,
  speakWord,
  loadingWords,
  practiceHistory,
  user,
  setCurrentView,
  wrongWordsCount,
}) {
  const goal = readDailyGoal();
  // Daha önce cevaplanan kelimeye dönüldü (cevap animasyonu sırasında değil)
  const reviewing = Boolean(locked) && !feedback && !buttonCooldown;
  const today = useMemo(() => lastSevenDays(practiceHistory)[6]?.studied || 0, [practiceHistory]);
  const total = practiceWords.length;
  const position = total ? currentWordIndex + 1 : 0;
  const progressPct = total ? Math.round((position / total) * 100) : 0;

  const segValue = SEGMENTS.some((s) => s.value === practiceLevel) ? practiceLevel : null;
  const otherValue = OTHER_LEVELS.some((s) => s.value === practiceLevel) ? practiceLevel : "";
  const otherLabel = OTHER_LEVELS.find((s) => s.value === otherValue)?.label;

  const heading =
    today >= goal
      ? "Bugünkü hedefini tamamladın"
      : today > 0
        ? `Hedefe ${goal - today} kelime kaldı`
        : `Bugün ${goal} kelime hedefin var`;

  // Klavye: ← bilmiyorum, → biliyorum, boşluk kartı çevirir.
  const handlers = useRef({});
  useEffect(() => {
    handlers.current = { handleAnswer, flipCard, buttonCooldown, currentWord };
  });
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (isTypingTarget(e.target)) return;
      if (document.querySelector(".wbnav-drawer.is-open, .login-overlay, .pricing-overlay, .badge-modal-overlay")) return;
      const h = handlers.current;
      if (!h.currentWord) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (!h.buttonCooldown) h.handleAnswer(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (!h.buttonCooldown) h.handleAnswer(true);
      } else if (e.key === " " || e.code === "Space") {
        const tag = e.target?.tagName;
        if (tag === "BUTTON" || tag === "A") return;
        e.preventDefault();
        h.flipCard();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="home">
      <div className="home-main">
        <header className="home-head">
          <div>
            <span className="home-eyebrow">Kelime çalışması{otherLabel ? ` · ${otherLabel}` : ""}</span>
            <h1 className="home-title">{heading}</h1>
          </div>
          <div className="home-levels">
            <div className="home-seg" role="group" aria-label="Çalışma seviyesi">
              {SEGMENTS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className={segValue === s.value ? "is-on" : ""}
                  aria-pressed={segValue === s.value}
                  onClick={() => setPracticeLevel(s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <label className={`home-other ${otherValue ? "is-on" : ""}`}>
              <span className="sr-only">Diğer seviyeler</span>
              <select value={otherValue} onChange={(e) => e.target.value && setPracticeLevel(e.target.value)}>
                <option value="">Diğer</option>
                {OTHER_LEVELS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <Icon name="chevronDown" size={14} />
            </label>
          </div>
        </header>

        {practiceLevel === "CUSTOM" && (
          <div className="home-custom">
            <Icon name="layers" size={16} />
            Kendi desteni çalışıyorsun.
            <button type="button" onClick={() => setPracticeLevel("ALL")}>Tüm kelimelere dön</button>
          </div>
        )}

        <div className="home-meta">
          <span className="home-count">
            <b>{position.toLocaleString("tr-TR")}</b> / {total.toLocaleString("tr-TR")}
          </span>
          <span className="home-bar" aria-hidden="true">
            <i style={{ width: `${progressPct}%` }} />
          </span>
          <span className="home-stat"><i className="dot dot--good" />{stats.known}<span className="home-stat-label"> biliyorum</span></span>
          <span className="home-stat"><i className="dot dot--bad" />{stats.unknown}<span className="home-stat-label"> bilmiyorum</span></span>
          {combo >= 2 ? (
            <span key={combo} className={`home-combo ${combo >= 5 ? "is-hot" : ""}`} title="Üst üste doğru">
              <Icon name="flame" size={13} /> {combo} üst üste
            </span>
          ) : null}
          <VoiceSettings className="home-voice" />
          <button type="button" className="home-iconbtn home-iconbtn--sm" onClick={resetStats} title="Bu oturumun sayaçlarını sıfırla" aria-label="Sayaçları sıfırla">
            <Icon name="repeat" size={15} />
          </button>
        </div>

        {total > 0 && currentWord ? (
          <Flashcard
            word={currentWord}
            isFlipped={isFlipped}
            flipCard={flipCard}
            showHint={showHint}
            setShowHint={setShowHint}
            showExample={showExample}
            setShowExample={setShowExample}
            feedback={feedback}
            feedbackMessage={feedbackMessage}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            speakWord={speakWord}
          />
        ) : (
          <div className="home-card home-empty">
            {loadingWords ? "Kelimeler yükleniyor…" : "Bu seviyede kelime bulunamadı. Başka bir seviye seç."}
          </div>
        )}

        <div className="home-answers">
          <button type="button" className={`home-ans home-ans--no ${feedback?.type === "wrong" ? "is-flash" : ""} ${reviewing && !locked.known ? "is-picked" : ""}`} onClick={() => handleAnswer(false)} disabled={buttonCooldown || !currentWord || Boolean(locked)}>
            <Icon name="x" size={18} /> Bilmiyorum
          </button>
          <button type="button" className={`home-ans home-ans--yes ${feedback?.type === "correct" ? "is-flash" : ""} ${reviewing && locked.known ? "is-picked" : ""}`} onClick={() => handleAnswer(true)} disabled={buttonCooldown || !currentWord || Boolean(locked)}>
            <Icon name="check" size={18} /> Biliyorum
          </button>
        </div>
        {reviewing ? <AnswerLockNote known={locked.known} onContinue={goToOpenWord} /> : null}

        <div className="home-nav">
          <button type="button" className="home-textbtn" onClick={prevWord} disabled={currentWordIndex === 0 || buttonCooldown}>
            <Icon name="chevronLeft" size={16} /> Önceki
          </button>
          <span className="home-keys" aria-hidden="true">
            <kbd>←</kbd> bilmiyorum · <kbd>→</kbd> biliyorum · <kbd>Boşluk</kbd> çevir
          </span>
          <button type="button" className="home-textbtn" onClick={nextWord} disabled={currentWordIndex >= total - 1 || buttonCooldown}>
            Sonraki <Icon name="chevronRight" size={16} />
          </button>
        </div>

        <div className="home-strip">
          <button type="button" className="home-card home-mini" onClick={() => setCurrentView("test")}>
            <span className="home-mini-ic"><Icon name="test" size={18} /></span>
            <span className="home-mini-text">
              <strong>Kendini test et</strong>
              <span>Çoktan seçmeli sorularla öğrendiklerini ölç.</span>
            </span>
          </button>
          <button type="button" className="home-card home-mini" onClick={() => setCurrentView("wrong-words")}>
            <span className="home-mini-ic"><Icon name="repeat" size={18} /></span>
            <span className="home-mini-text">
              <strong>Yanlışlarını tekrar et</strong>
              <span>{wrongWordsCount > 0 ? `${wrongWordsCount} kelime seni bekliyor.` : "Bilmediğin kelimeler burada toplanır."}</span>
            </span>
          </button>
          <button type="button" className="home-card home-mini" onClick={() => setCurrentView("matching-game")}>
            <span className="home-mini-ic"><Icon name="grid" size={18} /></span>
            <span className="home-mini-text">
              <strong>Eşleştirme oyunu</strong>
              <span>Kelimeyi anlamıyla eşleştir, hızını gör.</span>
            </span>
          </button>
        </div>
      </div>

      <aside className="home-rail" aria-label="Günün kelimesi ve ilerleme">
        <WordOfTheDayCard onOpen={() => setCurrentView("word-of-the-day")} speak={speakWord} />
        <DailyGoalCard
          practiceHistory={practiceHistory}
          goal={goal}
          streak={user?.streak || 0}
          onOpenDashboard={() => setCurrentView("dashboard")}
        />
        <TipCard />
      </aside>
    </div>
  );
}
