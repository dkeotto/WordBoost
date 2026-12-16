import Icon from "../Icon";

/** Sayfa başlığı: küçük üst etiket, başlık, açıklama ve sağda düğmeler. */
export function SecHeader({ eyebrow, title, sub, actions, icon }) {
  return (
    <header className="sec-head">
      <div className="sec-head-text">
        {eyebrow && (
          <span className="sec-eyebrow">
            {icon && <Icon name={icon} size={14} />}
            {eyebrow}
          </span>
        )}
        <h1 className="sec-title">{title}</h1>
        {sub && <p className="sec-sub">{sub}</p>}
      </div>
      {actions && <div className="sec-head-actions">{actions}</div>}
    </header>
  );
}

/** Yatay seçenek düğmeleri (seviye, kaynak, sekme). */
export function Chips({ options, value, onChange, label, className = "" }) {
  return (
    <div className={`sec-chips ${className}`.trim()} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`sec-chip${value === o.value ? " is-on" : ""}`}
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <Icon name={o.icon} size={15} />}
          <span>{o.label}</span>
          {o.count != null && <em>{o.count}</em>}
        </button>
      ))}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder, label = "Ara" }) {
  return (
    <label className="sec-search">
      <span className="sec-visually-hidden">{label}</span>
      <svg className="sec-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {value && (
        <button type="button" className="sec-icon-btn sec-search-clear" onClick={() => onChange("")} aria-label="Aramayı temizle">
          <Icon name="x" size={16} />
        </button>
      )}
    </label>
  );
}

/** Kelime kartı: terim, seviye, anlam, ipucu; telaffuz ve favori düğmeleri. */
export function WordCard({ term, level, meaning, hint, tag, isFav, onFav, onSpeak, tone, footer }) {
  return (
    <article className={`sec-word${tone ? ` sec-word--${tone}` : ""}`}>
      <div className="sec-word-top">
        <div className="sec-word-tags">
          {level && <span className="sec-level">{level}</span>}
          {tag && <span className="sec-tag">{tag}</span>}
        </div>
        <div className="sec-word-actions">
          {onSpeak && (
            <button type="button" className="sec-icon-btn" onClick={onSpeak} aria-label={`${term} telaffuz`} title="Telaffuz">
              <Icon name="volume" size={17} />
            </button>
          )}
          {onFav && (
            <button
              type="button"
              className={`sec-icon-btn sec-fav${isFav ? " is-on" : ""}`}
              onClick={onFav}
              aria-pressed={!!isFav}
              aria-label={isFav ? `${term} favorilerden çıkar` : `${term} favorilere ekle`}
              title={isFav ? "Favorilerden çıkar" : "Favorilere ekle"}
            >
              <Icon name="star" size={17} />
            </button>
          )}
        </div>
      </div>
      <h3 className="sec-word-term" lang="en">{term}</h3>
      {meaning && <p className="sec-word-meaning">{meaning}</p>}
      {hint && <p className="sec-word-hint">{hint}</p>}
      {footer && <div className="sec-word-foot">{footer}</div>}
    </article>
  );
}

export function EmptyState({ icon = "info", title, text, action }) {
  return (
    <div className="sec-empty" role="status">
      <span className="sec-empty-icon"><Icon name={icon} size={22} /></span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ShowMore({ hasMore, remaining, onMore }) {
  if (!hasMore) return null;
  return (
    <div className="sec-more">
      <button type="button" className="sec-btn" onClick={onMore}>
        Daha fazla göster <span className="sec-muted">({remaining} kaldı)</span>
      </button>
    </div>
  );
}
