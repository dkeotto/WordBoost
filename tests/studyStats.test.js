const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAnswer, scoringKey, nextStreak, istanbulClock, newlyEarnedBadges } = require('../src/lib/studyStats');
const { failedWordsPipeline } = require('../src/routes/classes');
const { taskTypeForModule, recordAssignmentProgress } = require('../src/lib/assignmentProgress');

test('bir istek en fazla bir cevap sayılır', () => {
  assert.deepEqual(normalizeAnswer({ studied: 9999, known: 9999 }), { known: 1, unknown: 0 });
  assert.deepEqual(normalizeAnswer({ known: 1, unknown: 1 }), { known: 1, unknown: 0 });
  assert.deepEqual(normalizeAnswer({ unknown: 5 }), { known: 0, unknown: 1 });
  for (const bad of [undefined, {}, { known: -5 }, { known: 'x' }]) assert.equal(normalizeAnswer(bad), null);
});

test('soru kimliği: kelime ve modül ayrıdır, belirsiz istek puan yazmaz', () => {
  assert.equal(scoringKey({ wordTerm: ' Infect ' }), 'words:infect');
  assert.equal(scoringKey({ module: 'phrasal', item: 'B1__give__give up' }), 'phrasal:b1__give__give up');
  for (const bad of [undefined, {}, { wordTerm: '' }, { wordTerm: { $ne: 1 } }, { wordTerm: 'x'.repeat(200) }, { module: 'uydurma', item: 'a' }, { module: 'draw' }]) {
    assert.equal(scoringKey(bad), null);
  }
});

test('gün Türkiye gece yarısında değişir, UTC gece yarısında değişmez', () => {
  // 21:30Z = İstanbul 00:30 (ertesi gün)
  const evening = { streak: 4, lastStudyDate: new Date('2026-03-10T18:00:00Z') }; // İst. 10 Mart 21:00
  assert.equal(nextStreak(evening, new Date('2026-03-10T20:59:00Z')), 4);
  assert.equal(nextStreak(evening, new Date('2026-03-10T21:30:00Z')), 5);
  // UTC'de gün değişti ama İstanbul'da aynı gün (00:30 → 04:00)
  const night = { streak: 4, lastStudyDate: new Date('2026-03-10T21:30:00Z') };
  assert.equal(nextStreak(night, new Date('2026-03-11T01:00:00Z')), 4);
  assert.equal(nextStreak(night, new Date('2026-03-13T09:00:00Z')), 1);
  assert.equal(nextStreak({}, new Date()), 1);
});

test('saat ve hafta sonu rozetleri Türkiye saatine göredir', () => {
  assert.deepEqual(istanbulClock(new Date('2026-03-13T21:30:00Z')), { hour: 0, weekend: true }); // Cmt 00:30
  const ids = (d) => newlyEarnedBadges({ stats: { known: 100 }, streak: 3, badges: ['streak_3'] }, new Date(d)).map((b) => b.id);
  assert.deepEqual(ids('2026-03-11T03:30:00Z'), ['known_100', 'early_bird']); // Çar 06:30
});

test('zor kelimeler sorgusu gerçek alanları okur', () => {
  const [match, group] = failedWordsPipeline(['s1'], Date.parse('2026-03-10T00:00:00Z'));
  assert.deepEqual(match.$match.userId, { $in: ['s1'] });
  assert.deepEqual(match.$match.deltaUnknown, { $gt: 0 });
  assert.deepEqual(group.$group._id, { $toLower: '$meta.term' });
});

test('ödev türü modülden belirlenir', () => {
  assert.equal(taskTypeForModule(''), 'general_practice');
  assert.equal(taskTypeForModule('speaking'), 'speaking_practice');
  assert.equal(taskTypeForModule('draw'), null);
});

function fakeDb({ progress, modifiedCount = 1, dup = false }) {
  const calls = { xp: 0, log: 0 };
  const lean = (v) => ({ lean: async () => v });
  return { calls, db: {
    ClassMembership: { find: () => lean([{ classId: 'c1' }]) },
    Assignment: { find: () => lean([{ _id: 'a1', classId: 'c1', targetCount: 5, title: 'T' }]) },
    AssignmentProgress: {
      findOneAndUpdate: async () => { if (dup) throw Object.assign(new Error('dup'), { code: 11000 }); return { _id: 'p', progress }; },
      updateOne: async () => ({ modifiedCount }),
    },
    User: { updateOne: async () => { calls.xp += 1; } },
    ActivityLog: { create: async () => { calls.log += 1; } },
  } };
}

test('ödev ödülü yalnızca bir kez verilir', async () => {
  const cases = [[{ progress: 3 }, 1, 0], [{ progress: 5 }, 1, 1], [{ progress: 6, modifiedCount: 0 }, 1, 0], [{ dup: true }, 0, 0]];
  for (const [opts, updated, xp] of cases) {
    const { db, calls } = fakeDb(opts);
    assert.equal(await recordAssignmentProgress('u1', 'general_practice', new Date(), db), updated);
    assert.deepEqual(calls, { xp, log: xp });
  }
});
