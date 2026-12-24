const express = require('express');
const { User, PaintingEdit } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { answerLimiter } = require('../middleware/rateLimiters');
const { isDifficulty, startPuzzle, finishPuzzle } = require('../lib/collection');
const { openPaintings } = require('../lib/paintingCatalog');
const { pushAdminError } = require('../state');

const router = express.Router();

/** Kullanıcının tablo kartları: { "mona-lisa": { n: 2, at: "…" } } */
router.get('/', async (req, res) => {
  const user = await requireAuth(req, res, 'artCards');
  if (!user) return;
  res.json({ cards: user.artCards || {} });
});

/** Yöneticinin tablo değişiklikleri; hazır liste ön yüzde. */
router.get('/paintings', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-cache');
    res.json({ edits: await PaintingEdit.find().select('-_id -__v').lean() });
  } catch (e) {
    console.error('Paintings error:', e);
    res.status(500).json({ error: 'Tablolar yüklenemedi' });
  }
});

/** Yüklenen tablo görseli. Adreste sürüm olduğu için uzun süre önbellekte kalabilir. */
router.get('/paintings/:id/image', async (req, res) => {
  try {
    const doc = await PaintingEdit.findOne({ id: String(req.params.id) }).select('+image');
    if (!doc?.image) return res.status(404).json({ error: 'Görsel yok' });
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' });
    res.send(doc.image);
  } catch (e) {
    console.error('Painting image error:', e);
    res.status(500).json({ error: 'Görsel yüklenemedi' });
  }
});

const puzzleStep = (path, run) => router.post(path, answerLimiter, async (req, res) => {
  const user = await requireAuth(req, res, 'artCards puzzles badges');
  if (!user) return;
  const difficulty = req.body?.difficulty;
  if (!isDifficulty(difficulty)) return res.status(400).json({ error: 'Geçersiz zorluk' });
  try {
    await run(user, difficulty, res);
  } catch (e) {
    console.error('Collection error:', e);
    pushAdminError(e.message, { path: `/api/collection${path}` });
    res.status(500).json({ error: 'Koleksiyon güncellenemedi' });
  }
});

puzzleStep('/start', async (user, difficulty, res) => {
  res.json({ painting: await startPuzzle(User, user, difficulty, new Date(), openPaintings(await PaintingEdit.find().lean())) });
});

puzzleStep('/finish', async (user, difficulty, res) => {
  const result = await finishPuzzle(User, user, difficulty);
  if (!result) return res.status(409).json({ error: 'Bu bulmaca zaten kaydedildi ya da başlatılmadı' });
  res.json(result);
});

module.exports = router;
