/**
 * BOŞ bir veritabanına data/words.js içeriğini yükler (yerel geliştirme / ilk kurulum).
 * Mevcut Word koleksiyonunu SİLER; canlı veritabanında kullanmayın.
 * Canlı veritabanını güncellemek için: node scripts/word-curation/migrate.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { Word } = require('../src/models');

async function seed() {
  try {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI tanımlı değil');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Mongo connected');

    console.log('Eski kelimeler siliniyor...');
    await Word.deleteMany({});

    console.log('Yeni kelimeler ekleniyor...');
    const rawWords = require('../data/words');
    const validWords = Array.isArray(rawWords) ? rawWords.filter((w) => w && w.term && w.meaning) : [];
    await Word.insertMany(validWords);

    console.log(`${validWords.length} kelime Mongo'ya eklendi.`);
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
