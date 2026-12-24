/**
 * Sayaç, ödev ve kod sorgularını gerçek MongoDB'de dener. Yalnızca MONGO_TEST_URI varsa
 * çalışır (CI'da geçici konteyner); yerelde atlanır, üretim veritabanına bağlanmaz.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const express = require('express');
const jwt = require('jsonwebtoken');
const { getAdminJwtSecret } = require('../src/config');
const m = require('../src/models');
const { recordAssignmentProgress } = require('../src/lib/assignmentProgress');
const { issueCode, checkCode, MAX_ATTEMPTS } = require('../src/lib/verificationCodes');
const { scoreAnswerOnce, DAILY_SCORE_LIMIT } = require('../src/lib/studyStats');
const { startPuzzle, finishPuzzle } = require('../src/lib/collection');
const { failedWordsPipeline } = require('../src/routes/classes');

const uri = process.env.MONGO_TEST_URI;
const isLocal = /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri || '');

test('gerçek MongoDB', { skip: !isLocal && 'MONGO_TEST_URI yok' }, async (t) => {
  await mongoose.connect(uri, { dbName: `wb_test_${process.pid}` });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all([m.AssignmentProgress.init(), m.User.init()]);
  const user = await m.User.create({ username: 'ogrenci', email: 'o@example.com', stats: {} });

  await t.test('aynı anda gelen cevaplar ödevi doğru sayar, ödül bir kez verilir', async () => {
    const classId = new mongoose.Types.ObjectId();
    await m.ClassMembership.create({ classId, studentId: user._id });
    const a = await m.Assignment.create({ classId, title: 'T', taskType: 'general_practice', targetCount: 5, dueDate: new Date(Date.now() + 1e7) });
    await recordAssignmentProgress(user._id, 'general_practice');
    await Promise.all(Array.from({ length: 10 }, () => recordAssignmentProgress(user._id, 'general_practice')));
    const docs = await m.AssignmentProgress.find({ assignmentId: a._id }).lean();
    assert.equal(docs.length, 1);
    assert.deepEqual([docs[0].isCompleted, docs[0].progress], [true, 5]);
    assert.equal((await m.User.findById(user._id)).stats.xp, 50);
    assert.equal(await m.ActivityLog.countDocuments({ classId }), 1);
  });

  await t.test('aynı anda gelen kod denemeleri sınırı aşamaz; alanı olmayan eski hesap da çalışır', async () => {
    const doc = await m.User.findById(user._id);
    const code = issueCode(doc);
    await doc.save();
    await m.User.collection.updateOne({ _id: user._id }, { $unset: { verificationAttempts: '' } });
    const wrong = code === '111111' ? '222222' : '111111';
    const res = await Promise.all(Array.from({ length: 20 }, () => checkCode(m.User, user._id, wrong)));
    assert.equal(res.filter((r) => r === 'invalid').length, MAX_ATTEMPTS);
    assert.equal(await checkCode(m.User, user._id, code), 'locked');
  });

  await t.test('bir kelime günde bir kez sayılır; aynı anda gelen istekler ve günlük sınır dahil', async () => {
    const u = await m.User.create({ username: 'tekrar', email: 't@example.com', stats: {} });
    const known = { known: 1, unknown: 0 };
    const day = new Date('2026-03-10T10:00:00Z');
    const burst = await Promise.all(Array.from({ length: 20 }, () => scoreAnswerOnce(m.User, u, 'words:infect', known, day)));
    assert.equal(burst.filter(Boolean).length, 1);
    assert.equal(await scoreAnswerOnce(m.User, u, 'words:infect', { known: 0, unknown: 1 }, day), null);
    assert.equal((await scoreAnswerOnce(m.User, u, 'words:abandon', known, day)).stats.known, 2);
    const next = await scoreAnswerOnce(m.User, u, 'words:infect', known, new Date('2026-03-11T10:00:00Z'));
    assert.equal(next.stats.known, 3);
    assert.equal(next.scored?.keys, undefined);
    await m.User.updateOne({ _id: u._id }, { $set: { 'scored.keys': Array.from({ length: DAILY_SCORE_LIMIT - 1 }, (_, i) => `words:${i}`) } });
    const at = new Date('2026-03-11T11:00:00Z');
    assert.ok(await scoreAnswerOnce(m.User, u, 'words:son', known, at));
    assert.equal(await scoreAnswerOnce(m.User, u, 'words:fazla', known, at), null);
  });

  await t.test('koleksiyon: aynı bulmaca aynı anda iki kez bitirilse de tek kart gelir', async () => {
    const { _id } = await m.User.create({ username: 'koleksiyon', email: 'k@example.com', stats: {} });
    const load = () => m.User.findById(_id).select('artCards puzzles badges');
    const painting = await startPuzzle(m.User, await load(), 'easy', new Date(Date.now() - 60000));
    const user = await load();
    const won = await Promise.all(Array.from({ length: 10 }, () => finishPuzzle(m.User, user, 'easy')));
    assert.equal(won.filter(Boolean).length, 1);
    const after = await load();
    assert.equal(after.artCards[painting].n, 1);
    assert.ok(after.artCards[painting].at instanceof Date);
    assert.deepEqual([after.badges, after.puzzles?.easy], [['painter'], undefined]);
    assert.equal((await m.User.findById(_id)).artCards, undefined);
  });

  await t.test('yönetici tabloları: yetkisiz yazamaz; görsel yüklenir, sunulur ve geri alınır', async (t2) => {
    const app = express();
    app.use(express.json({ limit: '5mb' }));
    app.use('/api', require('../src/routes/adminPaintings'));
    app.use('/api/collection', require('../src/routes/collection'));
    const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    t2.after(() => server.close());
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const token = jwt.sign({ typ: 'wb_admin', sub: 'panel' }, getAdminJwtSecret());
    const put = (id, body, headers = { 'X-Admin-Token': token }) => fetch(`${base}/admin/paintings/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
    });
    const edits = async () => (await (await fetch(`${base}/collection/paintings`)).json()).edits;
    const form = { title: 'Ad', artist: 'Ressam', year: 1900, rarity: 'rare', value: 50, x: 50, y: 10, hidden: false };
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500, 7)]);

    assert.ok([401, 403].includes((await put('mona-lisa', form, {})).status));
    assert.equal((await put('uydurma', form)).status, 404);
    assert.equal((await put('new', form)).status, 400);
    assert.deepEqual(await edits(), []);

    const added = (await (await put('new', { ...form, image: jpeg.toString('base64') })).json()).painting;
    assert.match(added.id, /^tablo-/);
    assert.equal((await put('mona-lisa', { ...form, image: jpeg.toString('base64') })).status, 200);
    const list = await edits();
    assert.equal(list.length, 2);
    assert.ok(list.every((e) => e.imageVersion && !('image' in e)));
    const img = await fetch(`${base}/collection/paintings/${added.id}/image`);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), jpeg);

    assert.equal((await put('mona-lisa', { ...form, image: null })).status, 200);
    assert.equal((await fetch(`${base}/collection/paintings/mona-lisa/image`)).status, 404);
    assert.equal((await edits()).find((e) => e.id === 'mona-lisa').imageVersion, undefined);
  });

  await t.test('zor kelimeler gerçek kayıtlardan bulunur', async () => {
    const ev = (term, deltaUnknown) => ({ userId: user._id, activityType: 'word_answer', deltaUnknown, deltaKnown: 1 - deltaUnknown, meta: { term } });
    await m.ProgressEvent.create([ev('Abandon', 1), ev('abandon', 1), ev('infect', 1), ev('easy', 0)]);
    assert.deepEqual(await m.ProgressEvent.aggregate(failedWordsPipeline([user._id])),
      [{ _id: 'abandon', totalUnknown: 2 }, { _id: 'infect', totalUnknown: 1 }]);
  });
});
