import { useState } from "react";
import Icon from "../Icon";
import { SecHeader } from "./SecParts";
import "./sections.css";
import "./screens.css";

/** Oda oluştur / katıl. Alanlar App.jsx'te kimlikleriyle okunur (username-input, joincode-input). */
export function RoomMenuView({ username, createRoom, joinRoom, loading, error }) {
  const [code, setCode] = useState("");
  return (
    <div className="sec-page sec-page--narrow">
      <SecHeader
        eyebrow="Birlikte çalış"
        icon="users"
        title="Arkadaşlarla oda"
        sub="Bir oda aç, kodunu paylaş ve aynı kelimeler üzerinde birlikte çalışın."
      />

      {error && <div className="sec-verdict is-bad" role="alert"><p>{error}</p></div>}

      <section className="sec-card room-card">
        <label className="room-field">
          <span className="sec-label">Adın</span>
          <input id="username-input" type="text" placeholder="Odada görünecek adın" defaultValue={username} autoComplete="nickname" />
        </label>

        <div className="room-split">
          <div className="room-option">
            <span className="room-option-icon"><Icon name="sparkle" size={20} /></span>
            <h2>Yeni oda aç</h2>
            <p className="sec-muted">Kod otomatik oluşur, odanın yöneticisi sen olursun.</p>
            <button type="button" className="sec-btn sec-btn--primary sec-btn--block" onClick={createRoom} disabled={loading}>
              {loading ? "Oluşturuluyor…" : "Oda oluştur"}
            </button>
          </div>

          <div className="room-or" aria-hidden="true"><span>veya</span></div>

          <div className="room-option">
            <span className="room-option-icon"><Icon name="link" size={20} /></span>
            <h2>Koda katıl</h2>
            <input
              id="joincode-input"
              className="room-code-input"
              type="text"
              inputMode="text"
              placeholder="6 haneli kod"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter" && code.length === 6) joinRoom(); }}
              aria-label="Oda kodu"
            />
            <button type="button" className="sec-btn sec-btn--block" onClick={joinRoom} disabled={code.trim().length < 6}>
              Odaya katıl
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Odanın içi: kod, kişiler, başla / çık. */
export function RoomView({ roomCode, users, username, isHost, setCurrentView, leaveRoom }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* pano izni yoksa kod zaten ekranda */
    }
  };

  return (
    <div className="sec-page sec-page--narrow">
      <SecHeader
        eyebrow="Birlikte çalış"
        icon="users"
        title="Oda hazır"
        sub="Kodu arkadaşlarına gönder; katılan herkes aşağıda görünür."
      />

      <section className="sec-card room-code-card">
        <span className="sec-label">Oda kodu</span>
        <div className="room-code">
          <strong>{roomCode}</strong>
          <button type="button" className="sec-btn sec-btn--small" onClick={copy}>
            <Icon name={copied ? "check" : "doc"} size={15} /> {copied ? "Kopyalandı" : "Kopyala"}
          </button>
        </div>
        {isHost && <span className="sec-tag room-host"><Icon name="crown" size={13} /> Yönetici sensin</span>}
      </section>

      <section className="sec-card">
        <h2 className="sec-card-title"><Icon name="users" size={17} /> Odadakiler <em className="room-count">{users.length}</em></h2>
        <ul className="room-users">
          {users.map((u, i) => {
            const me = u.username === username;
            return (
              <li key={`${u.username}-${i}`} className={me ? "is-me" : ""}>
                <span className="sec-avatar sec-avatar--initial" aria-hidden="true">{(u.username || "?").charAt(0).toLocaleUpperCase("tr-TR")}</span>
                <span className="room-user-name">{u.username}{me && <em> (sen)</em>}</span>
                {u.isHost && <span className="sec-tag"><Icon name="crown" size={12} /> Yönetici</span>}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="room-actions">
        <button type="button" className="sec-btn sec-btn--ghost" onClick={leaveRoom}>
          <Icon name="logout" size={16} /> Odadan çık
        </button>
        <button type="button" className="sec-btn sec-btn--primary sec-btn--lg" onClick={() => setCurrentView("practice")}>
          <Icon name="play" size={16} /> Çalışmaya başla
        </button>
      </div>
    </div>
  );
}
