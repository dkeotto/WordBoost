import { useEffect, useState } from "react";
import PaintingCard from "../collection/PaintingCard";
import { RARITIES, paintingUrl } from "../../constants/paintings";
import { apiUrl } from "../../utils/apiUrl";
import { readResponseJson } from "../../utils/httpJson";
import { loadPaintings } from "../../utils/usePaintings";

const MAX_SIDE = 1200;
const EMPTY = { id: "new", title: "", artist: "", year: "", rarity: "common", value: 10, x: 50, y: 50, hidden: false };

/** Seçilen görseli küçültüp JPEG yapar; büyük fotoğraflar da böylece yüklenebilir. */
async function toJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PaintingEditor({ painting, token, onClose, onSaved }) {
  const [form, setForm] = useState(painting);
  /** undefined: görsel aynı kalır; null: özgün görsele dön; metin: yeni görsel */
  const [image, setImage] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isNew = painting.id === "new";
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const hasUpload = image || (image === undefined && painting.imageVersion);
  let preview = image;
  if (!image && !isNew) preview = paintingUrl(image === null ? { ...painting, imageVersion: undefined } : painting);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      setImage(await toJpeg(file));
    } catch {
      setError("Bu dosya görsel olarak açılamadı. JPG ya da PNG dene.");
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { title, artist, year, rarity, value, x, y, hidden } = form;
      const res = await fetch(apiUrl(`/api/admin/paintings/${painting.id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Admin-Token": token },
        body: JSON.stringify({ title, artist, year, rarity, value, x, y, hidden, image: image ? image.split(",")[1] : image }),
      });
      const data = await readResponseJson(res);
      if (!res.ok) throw new Error(data?.error || "Tablo kaydedilemedi");
      await onSaved(data.painting);
    } catch (err) {
      setError(err.message || "Tablo kaydedilemedi");
      setBusy(false);
    }
  };

  return (
    <div className="admin-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="adm-paint-title" onSubmit={save}>
        <div className="admin-modal-header">
          <h3 id="adm-paint-title">{isNew ? "Yeni tablo" : painting.title}</h3>
          <button type="button" className="admin-modal-close" onClick={onClose}>Kapat</button>
        </div>
        <div className="adm-paint-edit">
          <div className="adm-paint-image">
            <div className="adm-paint-preview">
              {preview ? <img src={preview} alt="Oyundaki görünüm" style={{ objectPosition: `${form.x}% ${form.y}%` }} /> : <span>Henüz görsel yok</span>}
            </div>
            <label className="adm-btn adm-paint-file">
              {isNew && !image ? "Görsel seç" : "Görseli değiştir"}
              <input type="file" accept="image/*" onChange={pickFile} />
            </label>
            {painting.file && hasUpload ? (
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setImage(null)}>Özgün görsele dön</button>
            ) : null}
            <label>Sağa / sola kaydır<input type="range" min="0" max="100" value={form.x} onChange={set("x")} /></label>
            <label>Yukarı / aşağı kaydır<input type="range" min="0" max="100" value={form.y} onChange={set("y")} /></label>
          </div>
          <div className="admin-modal-grid adm-paint-fields">
            <label className="admin-modal-wide">Tablo adı<input value={form.title} onChange={set("title")} maxLength={80} required /></label>
            <label className="admin-modal-wide">Ressam<input value={form.artist} onChange={set("artist")} maxLength={80} required /></label>
            <label>Yıl<input type="number" min="1" max="2100" value={form.year} onChange={set("year")} required /></label>
            <label>Koleksiyon değeri<input type="number" min="1" max="10000" value={form.value} onChange={set("value")} required /></label>
            <label className="admin-modal-wide">
              Nadirlik
              <select value={form.rarity} onChange={set("rarity")}>
                {Object.entries(RARITIES).map(([id, r]) => <option key={id} value={id}>{r.label}</option>)}
              </select>
            </label>
            <label className="admin-modal-wide admin-modal-check">
              <input type="checkbox" checked={form.hidden} onChange={(e) => setForm((f) => ({ ...f, hidden: e.target.checked }))} />
              <span>Oyundan kaldır (kazanmış olanların kartı kalır)</span>
            </label>
          </div>
        </div>
        {error ? <div className="admin-error" role="alert">{error}</div> : null}
        <div className="admin-modal-actions">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>Vazgeç</button>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={busy || (isNew && !image)}>{busy ? "Kaydediliyor…" : "Kaydet"}</button>
        </div>
      </form>
    </div>
  );
}

/** Resim bulmaca tablolarını görüntüleme, düzenleme ve ekleme. */
export default function AdminPaintings({ token }) {
  const [paintings, setPaintings] = useState([]);
  const [editing, setEditing] = useState(null);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    let live = true;
    loadPaintings({ fresh: true }).then((list) => { if (live) setPaintings(list); });
    return () => { live = false; };
  }, []);

  const onSaved = async (painting) => {
    setPaintings(await loadPaintings({ fresh: true }));
    setEditing(null);
    setSaved(`"${painting.title}" kaydedildi.`);
  };

  const sorted = [...paintings].sort((a, b) => b.value - a.value);
  const hidden = paintings.filter((p) => p.hidden).length;

  return (
    <section className="adm-card adm-block">
      <div className="adm-paint-head">
        <div>
          <h2>Bulmaca tabloları</h2>
          <p>{paintings.length} tablo{hidden ? `, ${hidden} tanesi oyunda değil` : ""}. Düzenlemek için bir tabloya dokun.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={() => { setSaved(""); setEditing(EMPTY); }}>Tablo ekle</button>
      </div>
      {saved ? <div className="admin-msg" role="status">{saved}</div> : null}
      <div className="art-grid">
        {sorted.map((p) => (
          <button key={p.id} type="button" className={`adm-paint${p.hidden ? " is-hidden" : ""}`} aria-label={`${p.title} tablosunu düzenle`} onClick={() => { setSaved(""); setEditing(p); }}>
            <PaintingCard painting={p} />
            {p.hidden ? <span className="adm-paint-off">Oyunda değil</span> : null}
          </button>
        ))}
      </div>
      {editing ? <PaintingEditor key={editing.id} painting={editing} token={token} onClose={() => setEditing(null)} onSaved={onSaved} /> : null}
    </section>
  );
}
