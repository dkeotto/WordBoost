import { useEffect, useMemo, useState } from "react";
import AdSlot from "./AdSlot";
import Icon from "./Icon";
import { getConsentStatus, openConsentDialog } from "../utils/consentStorage";
import { dashboardStats } from "../utils/dashboardStats";
import { isUserAdFree } from "../utils/premiumDisplay";
import { DAILY_GOAL_KEY, readDailyGoal } from "./home/homeData";
import { ActivityCard, DailyChart, HabitsCard, KpiRow, LevelsCard, ModulesCard, RecordsCard, WordsCard } from "./dashboard/DashParts";
import "./dashboard/dashboard.css";

function headline(s) {
  if (!s.hasData) return { title: "İlerlemen burada başlıyor", sub: "İlk kelime kartını çalıştığında seri, takvim ve seviye istatistiklerin burada oluşur." };
  if (s.today.studied >= s.today.goal) return { title: "Bugünkü hedef tamam", sub: `${s.today.studied} kelime çalıştın. Serin ${s.streak.current} gün oldu; yarın da gel, büyümeye devam etsin.` };
  if (s.today.studied > 0) return { title: `Hedefe ${s.today.left} kelime kaldı`, sub: `Bugün ${s.today.studied} kelime çalıştın. Birkaç dakika daha ve günlük hedef tamam.` };
  if (s.streak.current > 0) return { title: `${s.streak.current} günlük serini koru`, sub: "Bugün henüz çalışmadın. Seriyi sürdürmek için bir kart yeter." };
  return { title: "Yeniden başlamak için iyi bir gün", sub: "Bugün birkaç kelime çalış, yeni serin başlasın." };
}

const DashboardView = ({ words = [], practiceHistory = [], wrongWords = [], moduleStats, user, onLevelSelect, onStartCustom, onViewChange, speakWord }) => {
  const [goal, setGoal] = useState(readDailyGoal);
  const [consentStatus, setConsentStatus] = useState(() => getConsentStatus().status);

  useEffect(() => {
    const onChange = () => setConsentStatus(getConsentStatus().status);
    window.addEventListener("wb_consent_change", onChange);
    return () => window.removeEventListener("wb_consent_change", onChange);
  }, []);

  const s = useMemo(
    () => dashboardStats({ history: practiceHistory, words, goal, moduleStats }),
    [practiceHistory, words, goal, moduleStats]
  );
  const h = headline(s);

  const changeGoal = (v) => {
    setGoal(v);
    try { localStorage.setItem(DAILY_GOAL_KEY, String(v)); } catch { /* depolama kapalı */ }
  };

  const isPremium = isUserAdFree(user); // yalnızca reklamlar için
  const slotSide = import.meta.env.VITE_ADSENSE_SLOT_DASHBOARD_SIDEBAR;
  const slotInline = import.meta.env.VITE_ADSENSE_SLOT_DASHBOARD_INLINE;
  const adsOk = Boolean(import.meta.env.VITE_ADSENSE_CLIENT && slotSide && slotInline);
  const showAdsHint = !isPremium && adsOk && consentStatus !== "accepted";

  return (
    <div className="dsh-page">
      <header className="dsh-head">
        <div className="dsh-head-text">
          <span className="dsh-eyebrow">İlerleme paneli{user?.nickname || user?.username ? ` · ${user.nickname || user.username}` : ""}</span>
          <h1 className="dsh-title">{h.title}</h1>
          <p className="dsh-sub">{h.sub}</p>
        </div>
        <div className="dsh-head-actions">
          <button type="button" className="dsh-btn dsh-btn--primary" onClick={() => onViewChange("practice")}>
            <Icon name="play" size={16} /> {s.today.studied ? "Çalışmaya devam et" : "Çalışmaya başla"}
          </button>
          {wrongWords.length ? (
            <button type="button" className="dsh-btn" onClick={() => onViewChange("wrong-words")}>
              <Icon name="repeat" size={16} /> {wrongWords.length} tekrar
            </button>
          ) : null}
        </div>
      </header>

      {showAdsHint ? (
        <div className="dsh-notice" role="status">
          <span>Kişiselleştirilmiş reklamlar için çerez tercihini güncelleyebilirsin.</span>
          <button type="button" className="dsh-btn" onClick={() => openConsentDialog()}>Çerez tercihleri</button>
        </div>
      ) : null}

      {!user ? (
        <p className="dsh-notice dsh-notice--info">
          <Icon name="info" size={16} />
          <span>Bu istatistikler yalnızca bu cihazda tutuluyor. Giriş yaparsan ilerlemen hesabına kaydedilir ve her cihazda görünür.</span>
        </p>
      ) : null}

      <KpiRow s={s} goal={goal} onGoalChange={changeGoal} />

      <div className="dsh-grid">
        <div className="dsh-main">
          <ActivityCard s={s} />
          <DailyChart s={s} />
          <div className="dsh-two">
            <LevelsCard s={s} onLevel={onLevelSelect} />
            <HabitsCard s={s} />
          </div>
          <WordsCard
            s={s}
            wrongCount={wrongWords.length}
            speak={speakWord}
            onPractice={onStartCustom}
            onWrongList={() => onViewChange("wrong-words")}
          />
          <AdSlot slot={slotInline} className="ad-slot ad-inline" isPremium={isPremium} />
        </div>

        <aside className="dsh-side">
          <RecordsCard s={s} />
          <ModulesCard s={s} onOpen={onViewChange} />
          <AdSlot slot={slotSide} className="ad-slot ad-sidebar" isPremium={isPremium} />
        </aside>
      </div>
    </div>
  );
};

export default DashboardView;
