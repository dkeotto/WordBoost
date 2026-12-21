const express = require('express');
const mongoose = require('mongoose');
const { Word } = require('../models');
const { pushAdminError } = require('../state');

const router = express.Router();

/**
 * Veritabanı bağlı değilken ya da liste boşken boş dizi dönmek, uygulamada
 * "0 kelime" gibi görünür. Bunun yerine 503 döner; uygulama yeniden dener.
 */
function createWordsHandler({ getReadyState, findWords }) {
  return async function wordsHandler(req, res) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (getReadyState() !== 1) {
      res.setHeader('Retry-After', '5');
      return res.status(503).json({ error: 'Veritabanına şu an bağlanılamıyor.', code: 'db_unavailable' });
    }
    try {
      const words = await findWords();
      if (!Array.isArray(words) || words.length === 0) {
        res.setHeader('Retry-After', '5');
        return res.status(503).json({ error: 'Kelime listesi şu an boş geldi.', code: 'words_empty' });
      }
      return res.json(words);
    } catch (err) {
      console.error("WORD FETCH ERROR:", err);
      pushAdminError(err.message, { path: '/api/words' });
      res.setHeader('Retry-After', '5');
      return res.status(503).json({ error: 'Kelimeler şu an yüklenemedi.', code: 'db_error' });
    }
  };
}

router.get('/words', createWordsHandler({
  getReadyState: () => mongoose.connection.readyState,
  // Sadece practice/list için gerekli alanları çekiyoruz.
  findWords: () => Word.find()
    .select('term meaning hint example level ydt')
    .lean()
    .sort({ term: 1 })
    .maxTimeMS(5000),
}));

module.exports = router;
module.exports.createWordsHandler = createWordsHandler;
