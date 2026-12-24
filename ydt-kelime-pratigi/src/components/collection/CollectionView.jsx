import { useEffect, useMemo, useState } from "react";
import Icon from "../Icon";
import { Chips, SecHeader } from "../sections/SecParts";
import "../sections/sections.css";
import PaintingCard from "./PaintingCard";
import { RARITIES } from "../../constants/paintings";
import { usePaintings } from "../../utils/usePaintings";
import { collectionSummary } from "../../utils/puzzleRules";
import { apiUrl } from "../../utils/apiUrl";
import { readResponseJson } from "../../utils/httpJson";

/** Kullanıcının resim bulmacada kazandığı tablolar. */
export default function CollectionView({ user, onPlay, onLogin }) {
  const [state, setState] = useState({ status: "loading", cards: {} });
  const [rarity, setRarity] = useState("all");
  const [attempt, setAttempt] = useState(0);
  const token = user?.token;
  const paintings = usePaintings();

  useEffect(() => {
    if (!token) return undefined;
    let live = true;
    fetch(apiUrl("/api/collection"), { headers: { Authorization: token } })
      .then(async (r) => {
        const d = await readResponseJson(r);
        if (!r.ok) throw new Error(d?.error);
        if (live) setState({ status: "ready", cards: d.cards || {} });
      })
      .catch(() => { if (live) setState({ status: "error", cards: {} }); });
    return () => { live = false; };
  }, [token, attempt]);

  const s = useMemo(() => collectionSummary(state.cards, paintings), [state.cards, paintings]);
  const list = s.shown.filter((p) => rarity === "all" || p.rarity === rarity);

  const header = (
    <SecHeader
      eyebrow="Resim bulmaca"
      icon="layers"
      title="Koleksiyonum"
      sub="Çözdüğün her bulmaca bir tablo kartı kazandırır. Zor modda nadir tablo çıkma şansı daha yüksek."
      actions={<button type="button" className="sec-btn sec-btn--primary" onClick={onPlay}><Icon name="play" size={16} /> Bulmaca çöz</button>}
    />
  );

  if (!token) {
    return (
      <div className="sec-page">
        {header}
        <section className="sec-card">
          <p className="art-note">Kazandığın tabloların kaydedilmesi için giriş yapmalısın.</p>
          <div className="sec-actions"><button type="button" className="sec-btn" onClick={onLogin}><Icon name="login" size={16} /> Giriş yap</button></div>
        </section>
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <div className="sec-page">
        {header}
        <section className="sec-card" role="status">
          <p className="art-note">{state.status === "error" ? "Koleksiyonun şu an yüklenemedi." : "Koleksiyonun yükleniyor…"}</p>
          {state.status === "error" ? (
            <div className="sec-actions">
              <button type="button" className="sec-btn" onClick={() => { setState({ status: "loading", cards: {} }); setAttempt((n) => n + 1); }}>Tekrar dene</button>
            </div>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div className="sec-page">
      {header}
      <section className="sec-card art-summary">
        <div className="art-summary-top">
          <h2>{s.title || "Yeni başlayan koleksiyon"}</h2>
          <span className="art-note"><b>{s.count}</b> / {s.total} tablo · koleksiyon değeri <b>{s.value}</b></span>
        </div>
        <div className="sec-progress"><span style={{ width: `${(s.count / s.total) * 100}%` }} /></div>
        <p className="art-note">
          {s.next ? `${s.next.badge.name} unvanı için ${s.next.need - s.count} tablo kaldı.` : "En yüksek unvana ulaştın."}
        </p>
      </section>
      <Chips
        label="Nadirlik"
        value={rarity}
        onChange={setRarity}
        options={[
          { value: "all", label: `Tümü ${s.count}/${s.total}` },
          ...[...s.byRarity].reverse().map((r) => ({ value: r.id, label: `${RARITIES[r.id].label} ${r.count}/${r.total}` })),
        ]}
      />
      <div className="art-grid">
        {list.map((p) => <PaintingCard key={p.id} painting={p} copies={state.cards[p.id]?.n || 0} />)}
      </div>
    </div>
  );
}
