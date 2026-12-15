/**
 * Referans yükleyiciler: CEFR-J + Octanove seviye listeleri ve YDT kaynak kelimeleri.
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'data', 'word-curation');
const ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function parseCsv(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => {
    const m = l.match(/^("([^"]*)"|[^,]*),([^,]*),([^,]*)/);
    return m ? { head: m[2] ?? m[1], pos: m[3], level: m[4] } : null;
  }).filter((r) => r && ORDER.includes(r.level));
}

/** kelime → { levels: [...], pos: [...], min: en düşük seviye } */
function cefrMap() {
  const map = new Map();
  const add = (w, level, pos) => {
    const k = w.toLowerCase().trim();
    if (!k) return;
    if (!map.has(k)) map.set(k, { levels: [], pos: [] });
    map.get(k).levels.push(level);
    map.get(k).pos.push(pos);
  };
  for (const f of ['cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv']) {
    for (const r of parseCsv(path.join(DIR, 'reference', f))) for (const h of r.head.split('/')) add(h, r.level, r.pos);
  }
  for (const e of map.values()) e.min = e.levels.slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0];
  return map;
}

/** kelime → { sources: Set, aflLevel, exams } */
function ydtMap() {
  const data = JSON.parse(fs.readFileSync(path.join(DIR, 'ydt-sources.json'), 'utf8'));
  const map = new Map();
  for (const [key, src] of Object.entries(data.sources)) {
    for (const x of src.words) {
      if (!map.has(x.w)) map.set(x.w, { sources: new Set() });
      const e = map.get(x.w);
      e.sources.add(key);
      if (x.level) e.aflLevel = x.level;
      if (x.exams) e.exams = x.exams;
    }
  }
  return map;
}

module.exports = { cefrMap, ydtMap, ORDER };
