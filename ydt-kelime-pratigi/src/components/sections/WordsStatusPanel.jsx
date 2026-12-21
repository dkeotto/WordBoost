import Icon from "../Icon";
import "./sections.css";

/**
 * Kelime listesi henüz yoksa "0 kelime" yerine bu panel gösterilir:
 * yükleniyor ya da yüklenemedi + yeniden dene.
 */
export default function WordsStatusPanel({ status, onRetry, retrying }) {
  const failed = status === "error";
  return (
    <section className="sec-page sec-page--narrow">
      <div className="sec-card sec-empty" role={failed ? "alert" : "status"} aria-live="polite">
        <span className="sec-empty-icon" aria-hidden>
          <Icon name={failed ? "alert" : "book"} size={26} />
        </span>
        {failed ? (
          <>
            <h2 className="sec-card-title">Kelimeler şu an yüklenemedi</h2>
            <p className="sec-muted">
              Sunucuya ulaşılamıyor ya da veritabanı yeniden başlıyor. Birkaç saniye içinde kendiliğinden
              yeniden deneyeceğiz; istersen hemen de deneyebilirsin.
            </p>
            <button type="button" className="sec-btn sec-btn--primary" onClick={onRetry} disabled={retrying}>
              <Icon name="repeat" size={16} /> {retrying ? "Deneniyor…" : "Yeniden dene"}
            </button>
          </>
        ) : (
          <>
            <h2 className="sec-card-title">Kelimeler yükleniyor…</h2>
            <p className="sec-muted">Bağlantı yavaşsa bu birkaç saniye sürebilir.</p>
          </>
        )}
      </div>
    </section>
  );
}
