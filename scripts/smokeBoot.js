/**
 * Açılış (boot) smoke testi: uygulamayı gerçek bağımlılıklarla ayağa kaldırır,
 * mongoose/mail'i mock'lar (gerçek DB/SMTP yok) ve birkaç uca HTTP isteği atar.
 * Çıktıda "[smoke] BOOT OK" yoksa süreç 0 dışı kodla çıkar (tests/smoke.test.js bunu denetler).
 */
const path = require('path');
const repoRoot = path.join(__dirname, '..');

const PORT = Number(process.env.SMOKE_PORT || 31337);
process.env.PORT = String(PORT);
// Yönetici bilgisi yokken panel girişinin kapalı kaldığı denetlenir (.env'den de gelmesin)
process.env.ADMIN_USERNAME = '';
process.env.ADMIN_PASSWORD = '';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smoke';
process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const http = require('http');
const mongoose = require('mongoose');
const mail = require(path.join(repoRoot, 'src', 'mail'));
const models = require(path.join(repoRoot, 'src', 'models'));

mongoose.connect = async () => {
  console.log('[smoke] mongoose.connect mocked');
  return mongoose;
};
models.User.deleteMany = async () => ({ deletedCount: 0 });
if (models.AiChatThread && models.AiChatThread.syncIndexes) {
  models.AiChatThread.syncIndexes = async () => {};
}
mail.transporter.verify = async () => true;

process.on('uncaughtException', (e) => {
  console.error('[smoke] UNCAUGHT', e && e.stack ? e.stack : e);
  process.exit(2);
});

require(path.join(repoRoot, 'server.js'));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function request(method, p, headers) {
  return new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: p, method, headers: headers || {} },
      (r) => {
        let body = '';
        r.on('data', (d) => (body += d));
        r.on('end', () =>
          resolve({ status: r.statusCode, ct: r.headers['content-type'], body: body.slice(0, 160) })
        );
        r.resume();
      }
    );
    req.on('error', () => resolve(null));
    req.setTimeout(700, () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}
const hit = (p) => request('GET', p);

function postJson(p, obj) {
  const data = JSON.stringify(obj || {});
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: PORT,
        path: p,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
      },
      (r) => {
        let body = '';
        r.on('data', (d) => (body += d));
        r.on('end', () =>
          resolve({ status: r.statusCode, ct: r.headers['content-type'], body: body.slice(0, 160) })
        );
        r.resume();
      }
    );
    req.on('error', () => resolve(null));
    req.setTimeout(700, () => {
      req.destroy();
      resolve(null);
    });
    req.write(data);
    req.end();
  });
}

(async () => {
  for (let i = 0; i < 60; i++) {
      const probe = await hit('/api/health');
      const ready = await hit('/api/health/ready');
      if (probe) {
        const missing = await hit('/api/__definitely_missing__');
      const plans = await hit('/api/billing/plans');
      const billingStatus = await hit('/api/billing/status');
      const webhook = await request('POST', '/api/billing/paddle/webhook');
      const portal = await request('POST', '/api/billing/paddle/portal-link');
      const register = await postJson('/api/register', {});
      const forgot = await postJson('/api/forgot-password', {});
      const reset = await postJson('/api/reset-password', {});
      const verifyEmail = await postJson('/api/verify-email', {});
      const profile = await request('GET', '/api/profile');
      const me = await request('GET', '/api/me');
      const delProfile = await request('DELETE', '/api/profile');
      const profileSync = await postJson('/api/profile/sync', {});
      const statsUpdate = await postJson('/api/stats/update', {});
      const progressEvent = await postJson('/api/progress/event', {});
      const userSearch = await request('GET', '/api/users/search');
      const classesList = await request('GET', '/api/classes');
      const classesCreate = await postJson('/api/classes', {});
      const classesJoin = await postJson('/api/classes/join', {});
      const classesMe = await request('GET', '/api/classes/me');
      const assignmentIncrement = await postJson('/api/assignments/progress/increment', {});
      const aiWrite = await postJson('/api/ai/write', {});
      const aiRewrite = await postJson('/api/ai/rewrite', {});
      const aiThreads = await request('GET', '/api/ai/chat/threads');
      const adminSummary = await request('GET', '/api/admin/summary');
      const adminAiProviders = await request('GET', '/api/admin/ai-providers');
      const adminWords = await request('GET', '/api/admin/words');
      const adminLogin = await postJson('/api/admin/login', {});
      const roomsCreate = await postJson('/api/rooms', {});
      const corsBad = await request('GET', '/api/health', { Origin: 'https://evil.example' });
      const corsGood = await request('GET', '/api/health', { Origin: 'https://wordboost.com.tr' });
      const searchArray = await request('GET', '/api/users/search?q[$ne]=x');

      for (const [name, r] of [
        ['/api/health', probe],
        ['/api/__definitely_missing__', missing],
        ['/api/billing/plans', plans],
        ['/api/billing/status', billingStatus],
        ['POST /api/billing/paddle/webhook', webhook],
        ['POST /api/billing/paddle/portal-link', portal],
        ['POST /api/register', register],
        ['POST /api/forgot-password', forgot],
        ['POST /api/reset-password', reset],
        ['POST /api/verify-email', verifyEmail],
        ['GET /api/profile', profile],
        ['GET /api/me', me],
        ['DELETE /api/profile', delProfile],
        ['POST /api/profile/sync', profileSync],
        ['POST /api/stats/update', statsUpdate],
        ['POST /api/progress/event', progressEvent],
        ['GET /api/users/search', userSearch],
        ['GET /api/classes', classesList],
        ['POST /api/classes', classesCreate],
        ['POST /api/classes/join', classesJoin],
        ['GET /api/classes/me', classesMe],
        ['POST /api/assignments/progress/increment', assignmentIncrement],
        ['POST /api/ai/write', aiWrite],
        ['POST /api/ai/rewrite', aiRewrite],
        ['GET /api/ai/chat/threads', aiThreads],
        ['GET /api/admin/summary', adminSummary],
        ['GET /api/admin/ai-providers', adminAiProviders],
        ['GET /api/admin/words', adminWords],
        ['POST /api/admin/login', adminLogin],
        ['POST /api/rooms', roomsCreate],
        ['CORS evil origin', corsBad],
        ['CORS site origin', corsGood],
        ['GET /api/users/search?q[$ne]', searchArray],
      ]) {
        console.log('[smoke]', name, '=>', JSON.stringify(r));
      }

      const fails = [];
      if (probe.status !== 200) fails.push('health != 200');
      if (!ready || ready.status !== 503) fails.push('health/ready != 503 (dependency not configured in smoke)');
      if (!missing || missing.status !== 404) fails.push('missing != 404');
      if (!plans || plans.status === 404) fails.push('billing/plans 404');
      if (!billingStatus || billingStatus.status !== 401) fails.push('billing/status != 401');
      if (!webhook || webhook.status !== 401) fails.push('webhook != 401');
      if (!portal || portal.status !== 401) fails.push('portal-link != 401');
      if (!register || register.status !== 400) fails.push('register != 400');
      if (!forgot || forgot.status !== 404) fails.push('forgot-password != 404');
      if (!reset || reset.status !== 400) fails.push('reset-password != 400');
      if (!verifyEmail || verifyEmail.status !== 400) fails.push('verify-email != 400');
      if (!profile || profile.status !== 401) fails.push('profile != 401');
      if (!me || me.status !== 401) fails.push('me != 401');
      if (!delProfile || delProfile.status !== 401) fails.push('delete profile != 401');
      if (!profileSync || profileSync.status !== 401) fails.push('profile/sync != 401');
      if (!statsUpdate || statsUpdate.status !== 401) fails.push('stats/update != 401');
      if (!progressEvent || progressEvent.status !== 401) fails.push('progress/event != 401');
      if (!userSearch || userSearch.status !== 200) fails.push('users/search != 200');
      if (!classesList || classesList.status !== 401) fails.push('classes != 401');
      if (!classesCreate || classesCreate.status !== 401) fails.push('classes create != 401');
      if (!classesJoin || classesJoin.status !== 401) fails.push('classes/join != 401');
      if (!classesMe || classesMe.status !== 401) fails.push('classes/me != 401');
      if (!assignmentIncrement || assignmentIncrement.status !== 401) fails.push('assignments increment != 401');
      if (!aiWrite || aiWrite.status !== 401) fails.push('ai/write != 401');
      if (!aiRewrite || aiRewrite.status !== 401) fails.push('ai/rewrite != 401');
      if (!aiThreads || aiThreads.status !== 401) fails.push('ai/chat/threads != 401');
      if (!adminSummary || adminSummary.status !== 401) fails.push('admin/summary != 401');
      if (!adminAiProviders || adminAiProviders.status !== 401) fails.push('admin/ai-providers != 401');
      if (!adminWords || adminWords.status !== 401) fails.push('admin/words != 401');
      if (!adminLogin || adminLogin.status !== 503) fails.push('admin/login (ayarsız) != 503');
      if (!roomsCreate || roomsCreate.status !== 404) fails.push('rooms create (kaldırıldı) != 404');
      if (!corsBad || corsBad.status !== 403) fails.push('CORS evil origin != 403');
      if (!corsGood || corsGood.status !== 200) fails.push('CORS site origin != 200');
      if (!searchArray || searchArray.status !== 200 || searchArray.body !== '[]') fails.push('users/search object q != []');

      if (fails.length) {
        console.error('[smoke] FAIL:', fails.join(', '));
        process.exit(4);
      }
      console.log('[smoke] BOOT OK');
      process.exit(0);
    }
    await wait(250);
  }
  console.error('[smoke] server did not respond in time');
  process.exit(3);
})();
