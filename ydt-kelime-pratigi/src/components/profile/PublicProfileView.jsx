import { useEffect, useMemo, useState } from "react";
import Icon from "../Icon";
import WordOfTheDayCard from "../home/WordOfTheDayCard";
import { BadgesCard, CopyLinkButton, ProfileHero, ProgressCard, StatTiles } from "./ProfileParts";
import { profileSummary } from "../../utils/profileStats";
import { apiUrl } from "../../utils/apiUrl";
import { readResponseJson } from "../../utils/httpJson";
import "./profile.css";

function Skeleton() {
  return (
    <div className="prof-main" aria-busy="true" aria-label="Profil yükleniyor">
      <div className="prof-card prof-hero prof-skel">
        <span className="prof-skel-avatar" />
        <div className="prof-skel-lines"><span /><span /><span /></div>
      </div>
      <div className="prof-tiles">
        {[0, 1, 2, 3].map((i) => <div key={i} className="prof-card prof-tile prof-skel"><span className="prof-skel-block" /></div>)}
      </div>
    </div>
  );
}

/**
 * Başka bir kullanıcının herkese açık profili: /profile/<kullanıcı adı>.
 * onResolved(kullanıcı adı): sunucunun bulduğu adın doğru yazımı (adres düzeltilir, kendi profilinse oraya geçilir).
 */
export default function PublicProfileView({ username, viewer, setCurrentView, onLogin, onResolved, speakWord }) {
  const [state, setState] = useState({ status: "loading", user: null, for: null });

  useEffect(() => {
    if (!username) return undefined;
    const ctrl = new AbortController();
    fetch(apiUrl(`/api/users/${encodeURIComponent(username)}`), { signal: ctrl.signal })
      .then(async (res) => {
        const data = await readResponseJson(res);
        if (res.status === 404) return setState({ status: "missing", user: null, for: username });
        if (!res.ok || !data?.username) throw new Error(data?.error || `HTTP ${res.status}`);
        setState({ status: "ready", user: data, for: username });
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setState({ status: "error", user: null, for: username });
      });
    return () => ctrl.abort();
  }, [username]);

  const user = state.for === username ? state.user : null;
  const status = state.for === username ? state.status : "loading";
  const summary = useMemo(() => profileSummary(user), [user]);

  useEffect(() => {
    if (user?.username && onResolved) onResolved(user.username);
  }, [user, onResolved]);

  const back = (
    <button type="button" className="prof-back" onClick={() => setCurrentView("leaderboard")}>
      <Icon name="chevronLeft" size={16} /> Liderlik tablosu
    </button>
  );

  if (!username || status === "missing" || status === "error") {
    const missing = status !== "error";
    return (
      <div className="prof-page prof-page--narrow">
        {back}
        <section className="prof-card prof-empty">
          <span className="prof-empty-icon"><Icon name={missing ? "user" : "alert"} size={26} /></span>
          <h1>{missing ? "Bu kullanıcı bulunamadı" : "Profil şu an yüklenemedi"}</h1>
          <p>
            {missing
              ? `“@${username || ""}” adında bir WordBoost kullanıcısı yok. Kullanıcı adı değişmiş olabilir; liderlik tablosundan aramayı dene.`
              : "Bağlantında ya da sunucuda geçici bir sorun var. Birazdan tekrar dene."}
          </p>
          <button type="button" className="prof-btn prof-btn--primary" onClick={() => setCurrentView("leaderboard")}>
            <Icon name="users" size={16} /> Kullanıcı ara
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="prof-page">
      {status === "loading" || !user ? (
        <Skeleton />
      ) : (
        <div className="prof-main">
          {back}
          <ProfileHero user={user} summary={summary} isPremium={!!user.isPremium} actions={<CopyLinkButton username={user.username} />} />
          <StatTiles summary={summary} />
          <ProgressCard summary={summary} />
          <BadgesCard summary={summary} />
        </div>
      )}

      <aside className="prof-side" aria-label="WordBoost">
        {!viewer ? (
          <section className="prof-card prof-cta">
            <span className="prof-empty-icon"><Icon name="sparkle" size={22} /></span>
            <h2>Sen de serini başlat</h2>
            <p>Her gün birkaç dakika kart çalış, YDT kelimelerini kalıcı öğren ve rozetleri topla. Ücretsiz.</p>
            <button type="button" className="prof-btn prof-btn--primary" onClick={onLogin}>Ücretsiz hesap aç</button>
            <button type="button" className="prof-btn prof-btn--ghost" onClick={() => setCurrentView("practice")}>Hemen çalışmaya başla</button>
          </section>
        ) : null}
        <WordOfTheDayCard onOpen={() => setCurrentView("word-of-the-day")} speak={speakWord} />
      </aside>
    </div>
  );
}
