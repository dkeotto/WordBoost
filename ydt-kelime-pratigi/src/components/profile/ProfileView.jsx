import { useMemo, useState } from "react";
import Icon from "../Icon";
import AvatarBuilder from "../AvatarBuilder";
import WordOfTheDayCard from "../home/WordOfTheDayCard";
import TipCard from "../home/TipCard";
import { Avatar, BadgesCard, CopyLinkButton, ProfileHero, ProgressCard, StatTiles } from "./ProfileParts";
import { profileSummary } from "../../utils/profileStats";
import { apiUrl } from "../../utils/apiUrl";
import { readResponseJson } from "../../utils/httpJson";
import { formatPremiumUntilTr, isUserPremium } from "../../utils/premiumDisplay";
import { dashboardStats } from "../../utils/dashboardStats";
import { readDailyGoal } from "../home/homeData";
import { ActivityCard, LevelsCard } from "../dashboard/DashParts";
import "../dashboard/dashboard.css";
import "./profile.css";

const BIO_MAX = 160;

const SHORTCUTS = [
  { view: "dashboard", icon: "chart", label: "İlerleme panelim", hint: "Günlük çalışma ve modül istatistikleri" },
  { view: "wrong-words", icon: "repeat", label: "Yanlışlarım", hint: "Testte yanlış yaptığın kelimeler" },
  { view: "favorites", icon: "star", label: "Favorilerim", hint: "Yıldızladığın kelimeler" },
  { view: "collection", icon: "layers", label: "Koleksiyonum", hint: "Resim bulmacada kazandığın tablolar" },
  { view: "leaderboard", icon: "trophy", label: "Liderlik tablosu", hint: "Seriye göre sıralama" },
];

function EditForm({ user, onCancel, onSaved, logout }) {
  const [form, setForm] = useState({
    nickname: user.nickname || user.username,
    username: user.username,
    bio: user.bio || "",
    avatar: user.avatar || "",
  });
  const [showBuilder, setShowBuilder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Dosya en fazla 5 MB olabilir.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setForm((prev) => ({ ...prev, avatar: reader.result }));
    reader.readAsDataURL(file);
  };

  const save = async (e) => {
    e.preventDefault();
    setError("");
    const username = form.username.trim();
    if (username.length < 3 || /\s/.test(username)) {
      setError("Kullanıcı adı en az 3 karakter olmalı ve boşluk içermemeli.");
      return;
    }
    if (!user?.token) {
      setError("Oturumun sona ermiş. Çıkış yapıp tekrar giriş yap.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(apiUrl("/api/profile/update"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: user.token },
        body: JSON.stringify({ nickname: form.nickname.trim(), username, bio: form.bio, avatar: form.avatar }),
      });
      const data = await readResponseJson(res);
      if (data?.success) {
        onSaved({ ...user, ...data.user, token: user.token });
        return;
      }
      const msg = data?.error || "Kaydedilemedi.";
      if (/token|auth/i.test(msg)) {
        logout();
        return;
      }
      setError(msg);
    } catch (err) {
      setError(err?.message || "Bağlantı hatası.");
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm("Hesabını kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.")) return;
    try {
      const res = await fetch(apiUrl("/api/profile"), { method: "DELETE", headers: { Authorization: user.token } });
      if (res.ok) logout();
      else setError("Hesap silinemedi.");
    } catch {
      setError("Bağlantı hatası.");
    }
  };

  return (
    <form className="prof-card prof-edit" onSubmit={save} aria-labelledby="prof-edit-title">
      <h1 id="prof-edit-title" className="prof-edit-title">Profili düzenle</h1>

      <div className="prof-edit-avatar">
        <Avatar user={{ ...user, avatar: form.avatar }} size={72} />
        <button type="button" className="prof-btn prof-btn--ghost" onClick={() => setShowBuilder(true)}>
          <Icon name="palette" size={16} /> Avatarı değiştir
        </button>
      </div>
      {showBuilder ? (
        <AvatarBuilder
          initialSeed={user.username}
          setEditForm={setForm}
          handleFileChange={handleFileChange}
          onClose={() => setShowBuilder(false)}
        />
      ) : null}

      <div className="prof-fields">
        <label className="prof-field">
          <span>Görünen ad</span>
          <input value={form.nickname} maxLength={40} onChange={(e) => setForm({ ...form, nickname: e.target.value })} />
        </label>
        <label className="prof-field">
          <span>Kullanıcı adı</span>
          <div className="prof-input-prefix">
            <i>@</i>
            <input value={form.username} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setForm({ ...form, username: e.target.value.replace(/\s/g, "") })} />
          </div>
          <small>Profil adresin: wordboost.com.tr/profile/{encodeURIComponent(form.username.trim() || user.username)}</small>
        </label>
        <label className="prof-field prof-field--wide">
          <span>Biyografi</span>
          <textarea rows={3} maxLength={BIO_MAX} value={form.bio} placeholder="Kendinden kısaca bahset: hedefin, sınav tarihin…" onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          <small className="prof-counter">{form.bio.length} / {BIO_MAX}</small>
        </label>
      </div>

      {error ? <p className="prof-error" role="alert"><Icon name="alert" size={16} /> {error}</p> : null}

      <div className="prof-edit-actions">
        <button type="submit" className="prof-btn prof-btn--primary" disabled={saving}>
          <Icon name="check" size={16} /> {saving ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button type="button" className="prof-btn prof-btn--ghost" onClick={onCancel} disabled={saving}>Vazgeç</button>
      </div>

      <div className="prof-danger">
        <div>
          <strong>Hesabı sil</strong>
          <span>Profilin, ilerlemen, rozetlerin, yapay zekâ sohbetlerin ve sınıf üyeliklerin kalıcı olarak silinir.</span>
        </div>
        <button type="button" className="prof-btn prof-btn--danger" onClick={deleteAccount}>Hesabı sil</button>
      </div>
    </form>
  );
}

/** Kendi profilin: /profile/<kullanıcı adın>. */
export default function ProfileView({ user, setUser, logout, setCurrentView, onLogin, speakWord, practiceHistory, words, onLevelSelect }) {
  const [editing, setEditing] = useState(false);
  const summary = useMemo(() => profileSummary(user), [user]);
  const activity = useMemo(
    () => dashboardStats({ history: practiceHistory, words, goal: readDailyGoal() }),
    [practiceHistory, words]
  );

  if (!user) {
    return (
      <div className="prof-page prof-page--narrow">
        <section className="prof-card prof-empty">
          <span className="prof-empty-icon"><Icon name="user" size={26} /></span>
          <h1>Profilini görmek için giriş yap</h1>
          <p>Serin, rozetlerin ve kelime ilerlemen profilinde toplanır. Herkese açık profil adresini arkadaşlarınla paylaşabilirsin.</p>
          <button type="button" className="prof-btn prof-btn--primary" onClick={onLogin}><Icon name="login" size={16} /> Giriş yap</button>
        </section>
      </div>
    );
  }

  const premium = isUserPremium(user);

  const saved = (updated) => {
    setUser(updated);
    localStorage.setItem("wb_user", JSON.stringify(updated));
    setEditing(false);
  };

  return (
    <div className="prof-page">
      <div className="prof-main">
        {editing ? (
          <EditForm user={user} onCancel={() => setEditing(false)} onSaved={saved} logout={logout} />
        ) : (
          <ProfileHero
            user={user}
            summary={summary}
            isPremium={premium}
            actions={
              <>
                <button type="button" className="prof-btn prof-btn--primary" onClick={() => setEditing(true)}>
                  <Icon name="pen" size={16} /> Profili düzenle
                </button>
                <CopyLinkButton username={user.username} />
              </>
            }
          />
        )}
        {premium && user.premiumUntil && !editing ? (
          <p className="prof-premium-note"><Icon name="crown" size={14} /> Premium üyeliğin {formatPremiumUntilTr(user.premiumUntil)} tarihine kadar geçerli.</p>
        ) : null}
        <StatTiles summary={summary} />
        <ProgressCard summary={summary} own />
        {activity.hasData ? (
          <>
            <ActivityCard s={activity} compact />
            <LevelsCard s={activity} onLevel={onLevelSelect} />
          </>
        ) : null}
        <BadgesCard summary={summary} own />
      </div>

      <aside className="prof-side" aria-label="Kısayollar">
        <nav className="prof-card prof-links" aria-label="Hesap kısayolları">
          {SHORTCUTS.map((s) => (
            <button key={s.view} type="button" className="prof-link" onClick={() => setCurrentView(s.view)}>
              <span className="prof-link-icon"><Icon name={s.icon} size={16} /></span>
              <span className="prof-link-text"><strong>{s.label}</strong><small>{s.hint}</small></span>
              <Icon name="chevronRight" size={16} />
            </button>
          ))}
        </nav>
        <WordOfTheDayCard onOpen={() => setCurrentView("word-of-the-day")} speak={speakWord} />
        <TipCard />
      </aside>
    </div>
  );
}
