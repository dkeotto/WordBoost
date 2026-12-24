const express = require('express');
const { User } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { answerLimiter } = require('../middleware/rateLimiters');
const { isDifficulty, startPuzzle, finishPuzzle } = require('../lib/collection');
const { pushAdminError } = require('../state');

const router = express.Router();

/** Kullanıcının tablo kartları: { "mona-lisa": { n: 2, at: "…" } } */
router.get('/', async (req, res) => {
  const user = await requireAuth(req, res, 'artCards');
  if (!user) return;
  res.json({ cards: user.artCards || {} });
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
  res.json({ painting: await startPuzzle(User, user, difficulty) });
});

puzzleStep('/finish', async (user, difficulty, res) => {
  const result = await finishPuzzle(User, user, difficulty);
  if (!result) return res.status(409).json({ error: 'Bu bulmaca zaten kaydedildi ya da başlatılmadı' });
  res.json(result);
});

module.exports = router;
