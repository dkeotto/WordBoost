/**
 * Canlı Word koleksiyonunu words_fixed.js ile güvenli biçimde eşitler.
 *
 *   node scripts/word-curation/migrate.js --snapshot <dump.json>            # dry-run (yazmaz)
 *   node scripts/word-curation/migrate.js --snapshot <dump.json> --apply    # önce yedek alır, sonra yazar
 *
 * --snapshot: kürasyonun girdisi olan canlı veri dökümü (JSON dizi, _id alanlı).
 * Dökümden sonra admin panelinden değiştirilmiş ya da eklenmiş kelimelere dokunulmaz;
 * bunlara yalnızca "ydt" işareti verilir ve raporda listelenir.
 *
 * Gerekli ortam değişkeni: MONGO_URI
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const FIELDS = ['term', 'meaning', 'hint', 'example', 'level'];
const norm = (t) => String(t == null ? '' : t).trim().toLowerCase();
const same = (a, b) => FIELDS.every((f) => String(a[f] ?? '') === String(b[f] ?? ''));

/**
 * Saf planlama: hangi kelime güncellenecek, eklenecek, silinecek, korunacak.
 * dbDocs/snapshotDocs: { _id, term, meaning, hint, example, level, ydt? }
 * target: words_fixed.js dizisi; renamed: [{ from, to }]
 */
function plan(dbDocs, snapshotDocs, target, renamed = []) {
  const snap = new Map(snapshotDocs.map((d) => [String(d._id), d]));
  const targetByTerm = new Map(target.map((w) => [norm(w.term), w]));
  const renameTo = new Map(renamed.map((r) => [norm(r.from), norm(r.to)]));

  const updates = [];
  const deletes = [];
  const kept = [];
  const claimed = new Set();

  // Önce terimi zaten hedefle aynı olanlar, sonra yeniden adlandırılacaklar eşleşsin.
  const ordered = [...dbDocs].sort((a, b) => Number(renameTo.has(norm(a.term))) - Number(renameTo.has(norm(b.term))));

  for (const d of ordered) {
    const id = String(d._id);
    const before = snap.get(id);
    const editedAfterSnapshot = !before || !same(d, before);
    const key = targetByTerm.has(norm(d.term)) ? norm(d.term) : renameTo.get(norm(d.term));
    const t = key && targetByTerm.get(key);

    if (t && !claimed.has(key)) {
      claimed.add(key);
      if (editedAfterSnapshot) {
        if (d.ydt !== t.ydt) updates.push({ _id: d._id, set: { ydt: t.ydt }, reason: 'admin-edit-kept' });
        kept.push({ _id: d._id, term: d.term, reason: 'admin-edit-kept' });
      } else {
        const set = {};
        for (const f of [...FIELDS, 'ydt']) if ((d[f] ?? '') !== (t[f] ?? '')) set[f] = t[f];
        if (Object.keys(set).length) updates.push({ _id: d._id, set, reason: 'curated' });
      }
      continue;
    }

    if (editedAfterSnapshot) {
      kept.push({ _id: d._id, term: d.term, reason: t ? 'duplicate-edited' : 'not-in-list-edited' });
    } else {
      deletes.push({ _id: d._id, term: d.term, reason: t ? 'duplicate' : 'removed-by-curation' });
    }
  }

  const inserts = target.filter((w) => !claimed.has(norm(w.term)));
  return { updates, inserts, deletes, kept };
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const mongoose = require('mongoose');
  const { Word } = require(path.join(ROOT, 'src', 'models'));

  const apply = process.argv.includes('--apply');
  const snapshotFile = arg('--snapshot');
  if (!snapshotFile) throw new Error('--snapshot <dump.json> gerekli');
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI tanımlı değil');

  const snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
  const target = require(path.join(ROOT, 'words_fixed.js'));
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'word-curation', 'report.json'), 'utf8'));

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const db = await Word.find().lean();
    const p = plan(db, snapshot, target, report.renamed || []);
    console.log(`[migrate] veritabanı=${db.length} hedef=${target.length}`);
    console.log(`[migrate] güncellenecek=${p.updates.length} eklenecek=${p.inserts.length} silinecek=${p.deletes.length} korunacak(admin)=${p.kept.length}`);
    for (const k of p.kept) console.log(`  korunuyor: ${k.term} (${k.reason})`);

    if (!apply) {
      console.log('[migrate] dry-run: veritabanına yazılmadı. Uygulamak için --apply ekleyin.');
      return;
    }

    const dir = path.join(ROOT, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const backup = path.join(dir, `words-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(backup, JSON.stringify(db));
    console.log(`[migrate] yedek: ${backup}`);

    const ops = [
      ...p.updates.map((u) => ({ updateOne: { filter: { _id: u._id }, update: { $set: u.set } } })),
      ...p.deletes.map((x) => ({ deleteOne: { filter: { _id: x._id } } })),
      ...p.inserts.map((w) => ({ insertOne: { document: w } })),
    ];
    for (let i = 0; i < ops.length; i += 1000) {
      await Word.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
    }
    console.log(`[migrate] tamam: ${await Word.countDocuments()} kelime`);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error('[migrate] HATA:', e.message);
    process.exit(1);
  });
}

module.exports = { plan };
