#!/usr/bin/env node
/**
 * Kelime listesi derleyicisi.
 *
 * Girdi : canlı veritabanı dökümü (GET /api/words çıktısı, JSON dizi) — admin düzeltmelerini içerir.
 * Kararlar: data/word-curation/*.json (her adımın gerekçesi dosyalarda)
 * Çıktı : words_fixed.js (seed + validate kaynağı) ve data/word-curation/report.json
 *
 * Kullanım: node scripts/word-curation/build.js <canli-dokum.json> [--write]
 *   --write olmadan yalnızca rapor yazdırılır.
 */
const fs = require('fs');
const path = require('path');
const { baseCandidates } = require('./lemma');
const { cefrMap, ydtMap } = require('./refs');
const { spellingVariants } = require('./spelling');

const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'data', 'word-curation');
const readJson = (name) => {
  const p = path.join(DIR, name);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
};
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const norm = (t) => String(t || '').toLowerCase().trim();

function stepRemovals(words, log) {
  const removals = readJson('removals.json');
  const drop = new Map();
  for (const [group, list] of Object.entries(removals)) {
    if (group.startsWith('_')) continue;
    for (const t of list) drop.set(norm(t), group);
  }
  const out = [];
  for (const w of words) {
    const g = drop.get(norm(w.term));
    if (g) log.removed.push({ term: w.term, reason: g });
    else out.push(w);
  }
  return out;
}

function stepInflections(words, log, refs) {
  const cfg = readJson('inflections.json');
  const keep = new Map(Object.entries(cfg.keep).map(([k, v]) => [norm(k), v]));
  const toSingular = new Map(Object.entries(cfg.toSingular).map(([k, v]) => [norm(k), v]));
  const terms = new Set(words.map((w) => norm(w.term)));
  const out = [];
  for (const w of words) {
    const t = norm(w.term);
    if (keep.has(t)) {
      if (w.meaning !== keep.get(t)) log.meaningFixed.push({ term: w.term, from: w.meaning, to: keep.get(t), reason: 'inflection-keep' });
      out.push({ ...w, meaning: keep.get(t) });
      continue;
    }
    if (toSingular.has(t)) {
      const [single, meaning] = toSingular.get(t);
      if (terms.has(single)) { log.removed.push({ term: w.term, reason: 'inflection-duplicate' }); continue; }
      log.renamed.push({ from: w.term, to: single });
      terms.add(single);
      out.push({ ...w, term: single, meaning, example: w.example && new RegExp(`\\b${single}`, 'i').test(w.example) ? w.example : '' });
      continue;
    }
    // CEFR'de veya YDT kaynaklarında geçen biçim gerçek bir sözcüktür (amazing, clothes, findings...)
    if (refs.cefr.has(t) || refs.ydt.has(t)) { out.push(w); continue; }
    const base = baseCandidates(t).find((b) => terms.has(b));
    if (base) { log.removed.push({ term: w.term, reason: `inflection-of:${base}` }); continue; }
    out.push(w);
  }
  return out;
}

/**
 * Seviye önceliği:
 *   1) CEFR-J (A1–B2) / Octanove (C1–C2): kelimenin listedeki en düşük seviyesi (en temel anlamı)
 *   2) EnglishAFL YDT listesindeki seviye
 *   3) levels-manual.json (elle verilmiş seviye)
 *   4) defaultUnlisted (referansta olmayan ileri seviye sözcükler → C2)
 */
function levelFor(term, refs, manual, fallback) {
  if (refs.overrides && refs.overrides.has(term)) return { level: refs.overrides.get(term), source: 'override' };
  const c = refs.cefr.get(term);
  if (c) return { level: c.min, source: 'cefr' };
  const afl = refs.ydt.get(term)?.aflLevel;
  if (afl && LEVELS.includes(afl)) return { level: afl, source: 'afl' };
  if (manual.has(term)) return { level: manual.get(term), source: 'manual' };
  if (fallback) return { level: fallback, source: 'manual' };
  return { level: refs.defaultUnlisted, source: 'default' };
}

function stepLevels(words, log, refs) {
  const cfg = readJson('levels-manual.json');
  const manual = new Map();
  for (const [lv, list] of Object.entries(cfg.levels)) for (const t of list) manual.set(norm(t), lv);
  refs.defaultUnlisted = cfg.defaultUnlisted;
  refs.overrides = new Map(Object.entries(cfg.overrides || {}).map(([t, lv]) => {
    if (!LEVELS.includes(lv)) throw new Error('levels-manual.json overrides: geçersiz seviye ' + t);
    return [norm(t), lv];
  }));
  log.levelSource = {};
  return words.map((w) => {
    const { level, source } = levelFor(w.term, refs, manual, w.manualLevel);
    log.levelSource[source] = (log.levelSource[source] || 0) + 1;
    if (w.level && level !== w.level && !w.manualLevel) log.levelChanged.push({ term: w.term, from: w.level, to: level, source });
    const { manualLevel, ...rest } = w;
    return { ...rest, level };
  });
}

/** Sitenin ön yüzünde zaten uygulanan anlam düzeltmelerini (wordMeaningCorrections.js) veriye işler. */
function stepFrontendCorrections(words, log, protectedTerms) {
  const file = path.join(ROOT, 'ydt-kelime-pratigi', 'src', 'data', 'wordMeaningCorrections.js');
  const src = fs.readFileSync(file, 'utf8').replace(/export\s+const\s+WORD_MEANING_CORRECTIONS\s*=/, 'module.exports =');
  const m = { exports: {} };
  new Function('module', src)(m);
  const corr = m.exports;
  return words.map((w) => {
    const c = corr[w.term];
    if (typeof c !== 'string' || !c.trim() || protectedTerms.has(w.term) || c.trim() === w.meaning) return w;
    log.meaningFixed.push({ term: w.term, from: w.meaning, to: c.trim(), reason: 'frontend-correction' });
    return { ...w, meaning: c.trim() };
  });
}

/**
 * Eski veride "İ" harfi büyük harfe çevrilirken "I" olmuş (Iddia, Iklim...).
 * Baştaki I'yı İ yapar; gerçekten ı ile başlayan kelimeler hariç.
 */
const DOTLESS_I_START = /^I(sır|ssız|rk|slak|slık|sıt|sın|lık|rin|vır|şık|sı$|lımlı)/;
function stepDottedCapitalI(words, log) {
  return words.map((w) => {
    if (!/^I[a-zçğışöü]/.test(w.meaning) || DOTLESS_I_START.test(w.meaning)) return w;
    const to = 'İ' + w.meaning.slice(1);
    log.meaningFixed.push({ term: w.term, from: w.meaning, to, reason: 'dotted-capital-i' });
    return { ...w, meaning: to };
  });
}

/** meanings.tsv: mevcut kelimeler için elle yazılmış anlam düzeltmeleri (son söz bunlarındır). */
function stepManualMeanings(words, log) {
  const file = path.join(ROOT, 'data', 'word-curation', 'meanings.tsv');
  const map = new Map();
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [term, meaning] = line.split('\t').map((x) => (x || '').trim());
    if (!term || !meaning) throw new Error(`meanings.tsv:${i + 1} eksik alan`);
    if (map.has(term)) throw new Error(`meanings.tsv:${i + 1} tekrar: ${term}`);
    map.set(term, meaning);
  });
  const seen = new Set();
  const out = words.map((w) => {
    if (!map.has(w.term)) return w;
    seen.add(w.term);
    const m = map.get(w.term);
    if (m === w.meaning) return w;
    log.meaningFixed.push({ term: w.term, from: w.meaning, to: m, reason: 'manual' });
    return { ...w, meaning: m };
  });
  const unknown = [...map.keys()].filter((t) => !seen.has(t));
  if (unknown.length) throw new Error('meanings.tsv listede olmayan terimler: ' + unknown.join(', '));
  return out;
}

/** examples.tsv: örneği boş olan mevcut kelimelere özgün örnek cümle. */
function stepExamples(words, log) {
  const file = path.join(DIR, 'examples.tsv');
  const map = new Map();
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const [term, ex] = line.split('\t').map((x) => (x || '').trim());
    if (!term || !ex) throw new Error(`examples.tsv:${i + 1} eksik alan`);
    if (map.has(term)) throw new Error(`examples.tsv:${i + 1} tekrar: ${term}`);
    map.set(term, ex);
  });
  const used = new Set();
  const out = words.map((w) => {
    if (!map.has(w.term) || w.example) return w;
    used.add(w.term);
    log.exampleAdded = (log.exampleAdded || 0) + 1;
    return { ...w, example: map.get(w.term) };
  });
  const unused = [...map.keys()].filter((t) => !used.has(t));
  if (unused.length) throw new Error('examples.tsv kullanılmayan terimler: ' + unused.join(', '));
  return out;
}

/** additions/*.tsv: term<TAB>meaning<TAB>hint<TAB>example[<TAB>level]. Seviye sütunu yalnızca referansta olmayan kelimeler için. */
function readAdditions() {
  const dir = path.join(DIR, 'additions');
  if (!fs.existsSync(dir)) return [];
  const rows = [];
  for (const file of fs.readdirSync(dir).filter((n) => n.endsWith('.tsv')).sort()) {
    fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (!line.trim() || line.startsWith('#')) return;
      const [term, meaning, hint = '', example = '', level = ''] = line.split('\t').map((x) => x.trim());
      if (!term || !meaning) throw new Error(`${file}:${i + 1} term/meaning eksik`);
      if (level && !LEVELS.includes(level)) throw new Error(`${file}:${i + 1} geçersiz seviye ${level}`);
      rows.push({ term: norm(term), meaning, hint, example, level, file });
    });
  }
  return rows;
}

function stepAdditions(words, log) {
  const have = new Set(words.map((w) => w.term));
  const out = words.slice();
  for (const a of readAdditions()) {
    if (have.has(a.term)) throw new Error(`ek dosyasındaki "${a.term}" zaten listede (${a.file})`);
    have.add(a.term);
    log.added.push(a.term);
    out.push({ term: a.term, meaning: a.meaning, hint: a.hint, example: a.example, level: a.level || undefined, manualLevel: a.level || undefined });
  }
  return out;
}

/** YDT kaynaklarından (veya İngiliz/Amerikan yazım varyantından) gelen her kelime ydt: true. */
function stepYdt(words, log, refs) {
  const ydtTerms = new Set(refs.ydt.keys());
  return words.map((w) => {
    const ydt = ydtTerms.has(w.term) || spellingVariants(w.term).some((v) => ydtTerms.has(v));
    if (ydt) log.ydt++;
    return { ...w, ydt };
  });
}

function build(inputPath) {
  const live = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const log = { input: live.length, removed: [], renamed: [], meaningFixed: [], levelChanged: [], added: [], ydt: 0 };
  let words = live.map(({ term, meaning, hint, example, level }) => ({ term: norm(term), meaning, hint: hint || '', example: example || '', level }));
  words = stepRemovals(words, log);
  const refs = { cefr: cefrMap(), ydt: ydtMap() };
  words = stepInflections(words, log, refs);
  const keepTerms = new Set(Object.keys(readJson('inflections.json').keep));
  words = stepFrontendCorrections(words, log, keepTerms);
  words = stepDottedCapitalI(words, log);
  words = stepManualMeanings(words, log);
  words = stepExamples(words, log);
  words = stepAdditions(words, log);
  words = stepLevels(words, log, refs);
  words = stepYdt(words, log, refs);
  words.sort((a, b) => a.term.localeCompare(b.term, 'en'));
  log.output = words.length;
  return { words, log };
}

if (require.main === module) {
  const input = process.argv[2];
  if (!input) { console.error('Kullanım: node scripts/word-curation/build.js <canli-dokum.json> [--write]'); process.exit(1); }
  const { words, log } = build(input);
  const byReason = {};
  for (const r of log.removed) { const k = r.reason.split(':')[0]; byReason[k] = (byReason[k] || 0) + 1; }
  console.log(`girdi ${log.input} → çıktı ${log.output}`);
  console.log('çıkarılan:', byReason);
  console.log('seviye kaynağı:', log.levelSource);
  console.log(`tekile çevrilen ${log.renamed.length}, anlamı düzeltilen ${log.meaningFixed.length}, seviyesi değişen ${log.levelChanged.length}, eklenen ${log.added.length}, YDT ${log.ydt}`);
  if (process.argv.includes('--write')) {
    const header = '// Bu dosya scripts/word-curation/build.js ile üretilir; elle düzenlemeyin.\n' +
      '// Kaynaklar ve atıflar: data/word-curation/reference/README.md\n';
    const body = words.map((w) => '  ' + JSON.stringify(w)).join(',\n');
    fs.writeFileSync(path.join(ROOT, 'words_fixed.js'), `${header}module.exports = [\n${body}\n];\n`);
    fs.writeFileSync(path.join(DIR, 'report.json'), JSON.stringify(log, null, 1));
    console.log('words_fixed.js ve report.json yazıldı');
  }
}

module.exports = { build, LEVELS, norm };
