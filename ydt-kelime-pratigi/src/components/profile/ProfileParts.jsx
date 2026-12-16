import { useEffect, useState } from "react";
import Icon from "../Icon";
import { avatarKind } from "../../utils/profileStats";
import { pathForView, canonicalUrl } from "../../seo/routes";

/** Rozetlerin çizgi simgeleri (emoji yerine). */
const BADGE_ICONS = {
  newbie: "sparkle",
  streak_3: "flame",
  streak_7: "bolt",
  streak_30: "trophy",
  known_100: "book",
  known_500: "school",
  known_1000: "crown",
  night_owl: "star",
  early_bird: "calendar",
  weekend_warrior: "target",
  painter: "palette",
};

function badgeIcon(id) {
  return BADGE_ICONS[id] || "trophy";
}

const nf = new Intl.NumberFormat("tr-TR");
const fmt = (n) => nf.format(n || 0);

/** Profil resmi; resim yoksa veya yüklenemezse adın baş harfi. */
export function Avatar({ user, size = 88 }) {
  const src = user?.avatar;
  const [failedSrc, setFailedSrc] = useState(null);
  const failed = failedSrc === src;
  const name = user?.nickname || user?.username || "?";
  const style = { width: size, height: size };
  if (avatarKind(src) === "image" && !failed) {
    return <img className="prof-avatar" style={style} src={src} alt="" onError={() => setFailedSrc(src)} />;
  }
  return (
    <span className="prof-avatar prof-avatar--initial" style={{ ...style, fontSize: size * 0.4 }} aria-hidden="true">
      {name.trim().charAt(0).toLocaleUpperCase("tr-TR") || "?"}
    </span>
  );
}

/** Profil bağlantısını panoya kopyalar. */
export function CopyLinkButton({ username }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  if (!username) return null;
  const url = canonicalUrl(pathForView("public-profile", username));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Profil bağlantın:", url);
    }
  };
  return (
    <button type="button" className="prof-btn prof-btn--ghost" onClick={copy} aria-live="polite">
      <Icon name={copied ? "check" : "link"} size={16} />
      {copied ? "Kopyalandı" : "Bağlantıyı kopyala"}
    </button>
  );
}

/** Üst kart: avatar, ad, kullanıcı adı, PRO, biyografi, katılım. */
export function ProfileHero({ user, summary, isPremium, actions, avatarSlot }) {
  return (
    <section className="prof-card prof-hero" aria-labelledby="prof-name">
      <div className="prof-hero-avatar">{avatarSlot || <Avatar user={user} />}</div>
      <div className="prof-hero-body">
        <div className="prof-hero-title">
          <h1 id="prof-name">{user.nickname || user.username}</h1>
          {isPremium ? (
            <span className="prof-pro" title="WordBoost Premium üyesi">
              <Icon name="crown" size={13} /> PRO
            </span>
          ) : null}
        </div>
        <p className="prof-handle">@{user.username}</p>
        <p className={`prof-bio ${user.bio ? "" : "is-empty"}`}>{user.bio || "Henüz biyografi eklenmemiş."}</p>
        {summary.joinedLabel ? (
          <p className="prof-joined">
            <Icon name="calendar" size={14} /> Katılım: {summary.joinedLabel}
          </p>
        ) : null}
      </div>
      {actions ? <div className="prof-hero-actions">{actions}</div> : null}
    </section>
  );
}

/** Dört sayı: seri, çalışılan, bilinen, başarı. */
export function StatTiles({ summary }) {
  const tiles = [
    { icon: "flame", value: summary.streak, unit: "gün", label: "Günlük seri", tone: "brand" },
    { icon: "layers", value: summary.studied, label: "Çalışılan kelime" },
    { icon: "check", value: summary.known, label: "Bilinen kelime", tone: "ok" },
    { icon: "target", value: `%${summary.successRate}`, label: "Başarı oranı", raw: true },
  ];
  return (
    <section className="prof-tiles" aria-label="İstatistikler">
      {tiles.map((t) => (
        <div key={t.label} className={`prof-card prof-tile ${t.tone ? `prof-tile--${t.tone}` : ""}`}>
          <Icon name={t.icon} size={18} />
          <strong>
            {t.raw ? t.value : fmt(t.value)}
            {t.unit ? <small> {t.unit}</small> : null}
          </strong>
          <span>{t.label}</span>
        </div>
      ))}
    </section>
  );
}

function Goal({ icon, title, step, unit, doneText }) {
  return (
    <div className="prof-goal">
      <div className="prof-goal-head">
        <span className="prof-goal-icon"><Icon name={icon} size={16} /></span>
        <div>
          <strong>{title}</strong>
          <span>
            {step ? `${fmt(step.target)} ${unit} hedefine ${fmt(step.remaining)} ${unit} kaldı` : doneText}
          </span>
        </div>
        {step ? <em>%{step.pct}</em> : <Icon name="check" size={16} />}
      </div>
      <div className="prof-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={step ? step.pct : 100} aria-label={title}>
        <span style={{ width: `${step ? step.pct : 100}%` }} />
      </div>
    </div>
  );
}

/** Bilinen / bilinmeyen dağılımı ve sıradaki iki hedef. */
export function ProgressCard({ summary, own }) {
  const total = summary.known + summary.unknown;
  const knownPct = total ? Math.round((summary.known / total) * 100) : 0;
  return (
    <section className="prof-card prof-section" aria-labelledby="prof-progress">
      <h2 id="prof-progress" className="prof-h2"><Icon name="chart" size={16} /> İlerleme</h2>
      {total > 0 ? (
        <>
          <div className="prof-split" aria-hidden="true">
            <span className="is-ok" style={{ width: `${knownPct}%` }} />
            <span className="is-bad" style={{ width: `${100 - knownPct}%` }} />
          </div>
          <div className="prof-split-legend">
            <span><i className="dot dot--ok" /> {fmt(summary.known)} biliyor</span>
            <span><i className="dot dot--bad" /> {fmt(summary.unknown)} tekrar edilecek</span>
          </div>
        </>
      ) : (
        <p className="prof-muted">{own ? "Kart çalıştıkça bilinen ve tekrar edilecek kelimelerin burada görünür." : "Henüz kelime çalışmamış."}</p>
      )}
      <div className="prof-goals">
        <Goal icon="book" title="Kelime hedefi" step={summary.nextKnown} unit="kelime" doneText="1.000 kelime hedefi tamamlandı" />
        <Goal icon="flame" title="Seri hedefi" step={summary.nextStreak} unit="gün" doneText="30 günlük seri tamamlandı" />
      </div>
    </section>
  );
}

/** Rozetler: kazanılanlar renkli, kalanlar (kendi profilinde) nasıl kazanılacağıyla birlikte soluk. */
export function BadgesCard({ summary, own }) {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const all = summary.earned.length + summary.locked.length;
  const list = own ? [...summary.earned.map((b) => ({ ...b, got: true })), ...summary.locked] : summary.earned.map((b) => ({ ...b, got: true }));
  return (
    <section className="prof-card prof-section" aria-labelledby="prof-badges">
      <div className="prof-section-head">
        <h2 id="prof-badges" className="prof-h2"><Icon name="trophy" size={16} /> Rozetler</h2>
        <span className="prof-count">{summary.earned.length} / {all}</span>
      </div>
      {list.length ? (
        <ul className="prof-badges">
          {list.map((b) => (
            <li key={b.id}>
              <button type="button" className={`prof-badge ${b.got ? "is-got" : ""}`} onClick={() => setOpen(b)} aria-label={`${b.name}${b.got ? "" : " (henüz kazanılmadı)"}`}>
                <span className="prof-badge-icon"><Icon name={badgeIcon(b.id)} size={20} /></span>
                <span className="prof-badge-name">{b.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="prof-muted">Henüz rozet kazanmamış.</p>
      )}
      {open ? (
        <div className="prof-modal-overlay" onClick={() => setOpen(null)}>
          <div className="prof-modal" role="dialog" aria-modal="true" aria-labelledby="prof-modal-title" onClick={(e) => e.stopPropagation()}>
            <span className={`prof-badge-icon prof-badge-icon--lg ${open.got ? "is-got" : ""}`}><Icon name={badgeIcon(open.id)} size={28} /></span>
            <h3 id="prof-modal-title">{open.name}</h3>
            <p>{open.desc}</p>
            <span className={`prof-modal-state ${open.got ? "is-got" : ""}`}>{open.got ? "Kazanıldı" : "Henüz kazanılmadı"}</span>
            <button type="button" className="prof-btn" onClick={() => setOpen(null)} autoFocus>Kapat</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
