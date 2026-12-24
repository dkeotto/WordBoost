/**
 * Koleksiyon tabloları: koddaki hazır liste + yöneticinin değişiklikleri (PaintingEdit).
 * Tablo hiç silinmez, yalnızca gizlenir; böylece kazanılmış kartlar kaybolmaz.
 */
const { PAINTINGS } = require('../constants/paintings');

const RARITIES = ['common', 'rare', 'ultra', 'legendary'];
const ID_RE = /^[a-z0-9-]{3,40}$/;
const MAX_IMAGE_BYTES = 1024 * 1024;

const isPaintingId = (id) => typeof id === 'string' && ID_RE.test(id);

/** Oyunda çıkabilecek tablolar: kimlik → nadirlik. */
function openPaintings(edits) {
  const open = { ...PAINTINGS };
  for (const e of edits) {
    if (e.hidden) delete open[e.id];
    else if (e.rarity) open[e.id] = e.rarity;
  }
  return open;
}

/** Yönetici formunu doğrular. @returns {{ error: string } | { value: object }} */
function cleanPainting(body) {
  const text = (v, max) => String(v ?? '').trim().slice(0, max);
  const whole = (v, min, max) => {
    const n = typeof v === 'string' && !v.trim() ? NaN : Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  };
  const value = {
    title: text(body?.title, 80),
    artist: text(body?.artist, 80),
    year: whole(body?.year, 1, 2100),
    rarity: RARITIES.includes(body?.rarity) ? body.rarity : null,
    value: whole(body?.value, 1, 10000),
    x: whole(body?.x, 0, 100),
    y: whole(body?.y, 0, 100),
    hidden: body?.hidden === true,
  };
  if (!value.title || !value.artist) return { error: 'Tablo adı ve ressam gerekli' };
  if (value.year === null) return { error: 'Yıl 1 ile 2100 arasında bir sayı olmalı' };
  if (!value.rarity) return { error: 'Nadirlik seç' };
  if (value.value === null) return { error: 'Değer 1 ile 10000 arasında bir sayı olmalı' };
  if (value.x === null || value.y === null) return { error: 'Görsel konumu geçersiz' };
  return { value };
}

/** Panelin küçültüp gönderdiği JPEG (base64). Başka dosya türü kabul edilmez. */
function decodeJpeg(base64) {
  if (typeof base64 !== 'string' || base64.length > MAX_IMAGE_BYTES * 1.4) return null;
  const buf = Buffer.from(base64, 'base64');
  const isJpeg = buf.length > 100 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return isJpeg && buf.length <= MAX_IMAGE_BYTES ? buf : null;
}

module.exports = { openPaintings, cleanPainting, decodeJpeg, isPaintingId };
