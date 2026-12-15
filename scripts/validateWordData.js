/**
 * CI-uyumlu kelime veri doğrulaması (Mongo/DB gerektirmez).
 * Kaynak: words_fixed.js (seed.js'in kullandığı veri seti).
 *
 * Kontroller: duplicate termNorm, boş/anlamsız meaning, CEFR enum dışı seviye,
 * boş term. Hata varsa 1 ile çıkar (CI'da kırmızı).
 */
const path = require('path');

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();

function loadWords() {
  const file = path.join(__dirname, '..', 'words_fixed.js');
  // eslint-disable-next-line global-require
  const data = require(file);
  if (!Array.isArray(data)) throw new Error('words_fixed.js bir dizi döndürmelidir');
  return data;
}

function validate(words) {
  const seen = new Map();
  const errors = [];
  const push = (kind, detail) => errors.push({ kind, detail });

  words.forEach((w, i) => {
    if (!w || typeof w !== 'object') {
      push('invalid-entry', `#${i}: nesne değil`);
      return;
    }
    const term = String(w.term == null ? '' : w.term).trim();
    const meaning = String(w.meaning == null ? '' : w.meaning).trim();

    if (!term) push('empty-term', `#${i}: term boş`);
    if (!meaning) push('empty-meaning', `#${i} (${term || '?'}): meaning boş`);

    if (w.level != null && String(w.level).trim() !== '' && !CEFR_LEVELS.includes(w.level)) {
      push('bad-level', `#${i} (${term || '?'}): level "${w.level}" CEFR dışı`);
    }

    const key = norm(term);
    if (key) {
      if (seen.has(key)) push('duplicate-term', `"${term}" (#${seen.get(key)} ve #${i})`);
      else seen.set(key, i);
    }
  });

  return { errors, unique: seen.size };
}

function main() {
  const words = loadWords();
  const { errors, unique } = validate(words);
  console.log(`[validateWordData] toplam=${words.length} benzersiz=${unique}`);

  if (errors.length) {
    const byKind = errors.reduce((acc, e) => {
      acc[e.kind] = (acc[e.kind] || 0) + 1;
      return acc;
    }, {});
    console.error('[validateWordData] HATALAR:', JSON.stringify(byKind));
    for (const e of errors.slice(0, 30)) console.error(`  - [${e.kind}] ${e.detail}`);
    if (errors.length > 30) console.error(`  ... ve ${errors.length - 30} tane daha`);
    process.exit(1);
  }

  console.log('[validateWordData] OK');
}

main();
