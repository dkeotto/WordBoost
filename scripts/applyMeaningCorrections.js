/**
 * Frontend kaynağındaki WORD_MEANING_CORRECTIONS düzeltmelerini DB'ye uygular.
 *
 * Kullanım:
 *   node scripts/applyMeaningCorrections.js            # dry-run (DB'siz de çalışır)
 *   node scripts/applyMeaningCorrections.js --apply    # MONGO_URI gerekir
 *
 * dry-run: düzeltmeleri words_fixed.js ile karşılaştırır, kaç terimin
 * değişeceğini raporlar (DB'ye yazmaz).
 */
const fs = require('fs');
const path = require('path');

const CORRECTIONS_FILE = path.join(
  __dirname, '..', 'ydt-kelime-pratigi', 'src', 'data', 'wordMeaningCorrections.js'
);

function loadCorrections() {
  const src = fs.readFileSync(CORRECTIONS_FILE, 'utf8');
  const code = src.replace(/export\s+const\s+WORD_MEANING_CORRECTIONS\s*=/, 'module.exports =');
  const mod = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function('module', 'exports', code)(mod, mod.exports);
  const corrections = mod.exports;
  if (!corrections || typeof corrections !== 'object') {
    throw new Error('wordMeaningCorrections.js okunamadı');
  }
  return corrections;
}

function normalizeKey(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

async function dryRun(corrections) {
  // eslint-disable-next-line global-require
  const words = require(path.join(__dirname, '..', 'words_fixed.js'));
  const byTerm = new Map();
  for (const w of words) byTerm.set(normalizeKey(w && w.term), w);

  let matched = 0;
  let unchanged = 0;
  const missing = [];
  for (const [term, meaning] of Object.entries(corrections)) {
    const w = byTerm.get(normalizeKey(term));
    if (!w) {
      missing.push(term);
      continue;
    }
    matched++;
    if (String(w.meaning || '').trim() === String(meaning || '').trim()) unchanged++;
  }

  console.log(`[meaningCorrections] düzeltme=${Object.keys(corrections).length}`);
  console.log(`[meaningCorrections] veri setinde eşleşen=${matched}, zaten doğru=${unchanged}`);
  if (missing.length) {
    console.log(`[meaningCorrections] veri setinde bulunamayan (${missing.length}): ${missing.slice(0, 15).join(', ')}${missing.length > 15 ? ' ...' : ''}`);
  }
  console.log('[meaningCorrections] DRY-RUN tamam (DB yazımı yok).');
}

async function apply(corrections) {
  const mongoose = require('mongoose');
  const { Word } = require(path.join(__dirname, '..', 'src', 'models'));
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('[meaningCorrections] MongoDB bağlandı');
    let updated = 0;
    for (const [term, meaning] of Object.entries(corrections)) {
      const res = await Word.updateMany(
        { term: new RegExp(`^\\s*${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i') },
        { $set: { meaning } }
      );
      updated += res.modifiedCount || 0;
    }
    console.log(`[meaningCorrections] güncellenen kayıt=${updated}`);
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

(async () => {
  const corrections = loadCorrections();
  if (process.argv.includes('--apply')) {
    if (!process.env.MONGO_URI) {
      console.error('[meaningCorrections] --apply için MONGO_URI gerekli');
      process.exit(1);
    }
    await apply(corrections);
  } else {
    await dryRun(corrections);
  }
})().catch((e) => {
  console.error('[meaningCorrections] Hata:', e && e.message ? e.message : e);
  process.exit(1);
});
