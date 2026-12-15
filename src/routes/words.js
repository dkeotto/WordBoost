const express = require('express');
const { Word } = require('../models');
const { pushAdminError } = require('../state');

const router = express.Router();

router.get('/words', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    console.log("Fetching words...");
    // Sadece practice/list için gerekli alanları çekiyoruz.
    const words = await Word.find()
      .select('term meaning hint example level ydt')
      .lean()
      .sort({ term: 1 })
      .maxTimeMS(5000);
    console.log(`Fetched ${words.length} words.`);
    res.json(words);
  } catch (err) {
    console.error("WORD FETCH ERROR:", err); 
    pushAdminError(err.message, { path: '/api/words' });
    res.status(500).json({ error: "Database error: " + err.message });
  }
});

module.exports = router;
