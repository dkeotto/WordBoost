const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { JWT_SECRET } = require('../src/config');
const m = require('../src/models');
const { apiLimiter, userOrIpKey } = require('../src/middleware/rateLimiters');

const ids = { owner: '6500000000000000000000a1', other: '6500000000000000000000a2', member: '6500000000000000000000b1', outsider: '6500000000000000000000b2' };
const classId = '6500000000000000000000c1';
const users = {
  [ids.owner]: { _id: ids.owner, role: 'teacher' }, [ids.other]: { _id: ids.other, role: 'teacher' },
  [ids.member]: { _id: ids.member, role: 'student' }, [ids.outsider]: { _id: ids.outsider, role: 'student' },
};
const chain = (v) => Object.assign(Promise.resolve(v), {
  select: () => chain(v), sort: () => chain(v), limit: () => chain(v), lean: () => chain(v), populate: () => chain(v),
});
const writes = [];
let dbDown = false;
m.User.findById = (id) => (dbDown ? { select: () => Promise.reject(new Error('db')), then: (a, b) => Promise.reject(new Error('db')).then(a, b) } : chain(users[id] || null));
m.User.findOne = () => chain(null);
m.User.create = async (d) => { writes.push(d); return { _id: 'new', ...d }; };
m.User.updateOne = async (q, u) => { writes.push(u); return {}; };
m.User.findByIdAndUpdate = (id, u) => { writes.push(u); return chain({ stats: { known: 1 }, streak: 1, badges: [] }); };
const scored = new Set();
m.User.findOneAndUpdate = (q, u) => {
  const key = q['scored.keys'].$ne;
  if (scored.has(key)) return chain(null);
  scored.add(key); writes.push(u);
  return chain({ stats: { known: 1 }, streak: 1, badges: [] });
};
m.Word.exists = async ({ term }) => (term.$in.includes('infect') ? { _id: 1 } : null);
m.Classroom.findById = (id) => chain(String(id) === classId ? { _id: classId, teacherId: ids.owner } : null);
m.ClassMembership.findOne = ({ studentId }) => chain(studentId === ids.member ? {} : null);
m.ClassMembership.find = () => chain([]);
m.ClassMembership.findOneAndUpdate = async () => ({});
m.Announcement.find = () => chain([{ content: 'gizli' }]);
m.ActivityLog.find = () => chain([]);
m.CustomDeck.find = () => chain([]);
m.Assignment.find = () => chain([]);
m.AssignmentProgress.find = () => chain([]);
m.ProgressEvent.aggregate = async () => [{ _id: 'abandon', totalUnknown: 3 }];
m.ProgressEvent.create = async () => ({});
m.WordStat.findOneAndUpdate = async () => ({});

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/api', apiLimiter);
for (const r of ['auth', 'profiles', 'classes', 'admin']) app.use('/api', require(`../src/routes/${r}`));
let base;
let server;
test.before(() => new Promise((ok) => { server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}/api`; ok(); }); }));
test.after(() => server.close());

const token = (id, opts = {}) => jwt.sign({ id, ...opts }, JWT_SECRET);
const call = async (method, path, id, body, headers = {}) => {
  const res = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(id && { Authorization: id.includes('.') ? id : token(id) }), ...headers },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
};

test('sınıf verisini yalnızca üyeler ve sınıfın öğretmeni görür', async () => {
  for (const p of ['announcements', 'activity-feed', 'custom-decks', 'assignments', 'leaderboard']) {
    const statuses = [];
    for (const who of ['owner', 'member', 'other', 'outsider']) statuses.push((await call('GET', `/classes/${classId}/${p}`, ids[who])).status);
    assert.deepEqual(statuses, [200, 200, 403, 403], p);
  }
  assert.equal((await call('GET', '/classes/bozuk-id/announcements', ids.owner)).status, 404);
});

test('başka öğretmen ve üye sınıfı yönetemez', async () => {
  for (const [method, p] of [['POST', 'assignments'], ['POST', 'announcements'], ['DELETE', `announcements/${classId}`], ['POST', 'custom-decks'], ['DELETE', `custom-decks/${classId}`], ['DELETE', `assignments/${classId}`], ['GET', 'analytics/failed-words'], ['GET', 'students'], ['GET', 'dashboard'], ['POST', 'import-csv']]) {
    for (const who of ['other', 'member']) assert.equal((await call(method, `/classes/${classId}/${p}`, ids[who], method === 'POST' ? {} : undefined)).status, 403, `${who} ${p}`);
  }
  const r = await call('GET', `/classes/${classId}/analytics/failed-words`, ids.owner);
  assert.deepEqual(r.body.items, [{ _id: 'abandon', totalUnknown: 3 }]);
});

test('ödevin ödülü ve destesi kaydedilir, başka sınıfın destesi bağlanamaz', async () => {
  let saved;
  m.Assignment.create = async (d) => { saved = d; return d; };
  m.CustomDeck.exists = async ({ _id, classId: c }) => (_id === 'deste1' && c === classId ? { _id } : null);
  const body = { title: 'T', taskType: 'general_practice', targetCount: 10, dueDate: '2030-01-01', rewardXp: 80, customDeckId: 'deste1' };
  assert.equal((await call('POST', `/classes/${classId}/assignments`, ids.owner, body)).status, 200);
  assert.deepEqual([saved.rewardXp, saved.customDeckId], [80, 'deste1']);
  assert.equal((await call('POST', `/classes/${classId}/assignments`, ids.owner, { ...body, customDeckId: 'baska' })).status, 400);
  await call('POST', `/classes/${classId}/assignments`, ids.owner, { ...body, rewardXp: 999999, customDeckId: '' });
  assert.deepEqual([saved.rewardXp, saved.customDeckId], [1000, undefined]);
});

test('CSV yeni öğrenci açar ve çalışan geçici şifre döner', async () => {
  writes.length = 0;
  const r = await call('POST', `/classes/${classId}/import-csv`, ids.owner, { csv: 'ali@example.com,ali11' });
  assert.deepEqual(r.body.failures, []);
  assert.equal(r.body.created[0].username, 'ali11');
  assert.equal(await bcrypt.compare(r.body.created[0].tempPassword, writes[0].password), true);
});

test('puan ve rozet istemciden yazılamaz', async () => {
  writes.length = 0;
  await call('POST', '/profile/sync', ids.member, { stats: { known: 99999 }, wrongWords: [] });
  assert.deepEqual(writes, [{ $set: { wrongWords: [] } }]);
  writes.length = 0;
  await call('POST', '/stats/update', ids.member, { studied: 5000, known: 5000, wordTerm: 'infect' });
  assert.deepEqual(writes.find((w) => w.$inc).$inc, { 'stats.studied': 1, 'stats.known': 1, 'stats.unknown': 0 });
  assert.equal((await call('POST', '/stats/update', ids.member, {})).status, 400);
  assert.equal((await call('POST', '/profile/badge', ids.member, { badgeId: 'streak_30' })).status, 400);
});

test('aynı kelime ikinci kez, uydurma ya da adsız kelime hiç puan yazmaz', async () => {
  scored.clear();
  const answer = (body) => call('POST', '/stats/update', ids.member, { known: 1, ...body });
  assert.equal((await answer({ wordTerm: 'infect' })).body.counted, true);
  writes.length = 0;
  for (const body of [{ wordTerm: 'infect' }, { wordTerm: 'infect', known: 0, unknown: 1 }, { wordTerm: 'uydurma' }, {}, { module: 'draw' }]) {
    const r = await answer(body);
    assert.deepEqual([r.status, r.body.counted], [200, false]);
  }
  assert.equal(writes.some((w) => w.$inc), false);
});

test('geçmiş uzayınca en yeni kayıtlar kalır', async () => {
  writes.length = 0;
  await call('POST', '/profile/sync', ids.member, { practiceHistory: Array.from({ length: 1200 }, (_, i) => ({ n: i })) });
  const saved = writes[0].$set.practiceHistory;
  assert.deepEqual([saved.length, saved[0].n], [1000, 0]);
});

test('şifre değişince eski oturum kapanır, yenisi çalışır; veritabanı hatası çıkış saydırmaz', async () => {
  const now = Math.floor(Date.now() / 1000);
  users[ids.member].passwordChangedAt = new Date(now * 1000 + 400);
  assert.equal((await call('GET', '/profile', token(ids.member, { iat: now - 60 }))).status, 401);
  assert.equal((await call('GET', '/profile', token(ids.member, { iat: now }))).status, 200);
  delete users[ids.member].passwordChangedAt;
  dbDown = true;
  assert.equal((await call('GET', '/me', ids.member)).status, 500);
  dbDown = false;
  assert.equal((await call('GET', '/me', 'bozuk.token.x')).status, 401);
});

test('kısa şifre reddedilir', async () => {
  const r = await call('POST', '/register', null, { username: 'ali', email: 'a@example.com', password: '1234567' });
  assert.deepEqual([r.status, r.body.error], [400, 'Şifre en az 8 karakter olmalı']);
});

test('yönetici girişi: ayar yoksa kapalı, doğruysa açık, 10 yanlıştan sonra durur', async () => {
  const old = { u: process.env.ADMIN_USERNAME, p: process.env.ADMIN_PASSWORD };
  delete process.env.ADMIN_USERNAME; delete process.env.ADMIN_PASSWORD;
  const from = (ip) => ({ 'X-Forwarded-For': ip });
  assert.equal((await call('POST', '/admin/login', null, { username: 'admin', password: '' }, from('198.51.100.1'))).status, 503);
  process.env.ADMIN_USERNAME = 'yonetici'; process.env.ADMIN_PASSWORD = 'test-degeri-ş';
  const good = { username: 'yonetici', password: 'test-degeri-ş' };
  assert.equal((await call('POST', '/admin/login', null, good, from('198.51.100.2'))).status, 200);
  for (let i = 0; i < 10; i += 1) assert.equal((await call('POST', '/admin/login', null, { ...good, password: 'x' }, from('198.51.100.3'))).status, 401);
  assert.equal((await call('POST', '/admin/login', null, good, from('198.51.100.3'))).status, 429);
  for (const [k, v] of [['ADMIN_USERNAME', old.u], ['ADMIN_PASSWORD', old.p]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
});

test('istek sınırı hesaba göredir; uydurma oturum IP sayacında kalır', async () => {
  const key = (authorization) => userOrIpKey({ headers: { authorization }, ip: '203.0.113.9' });
  assert.notEqual(key(token(ids.member)), key(token(ids.outsider)));
  assert.equal(key('sahte'), key(undefined));
  assert.equal(key(jwt.sign({ id: 'x' }, 'yanlis-anahtar')), key(undefined));
});
