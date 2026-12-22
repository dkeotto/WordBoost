const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const listen = (srv) => new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv.address().port)));

test('e-posta sunucusu yanıt vermese de site hemen açılır', async (t) => {
  // Bağlantıyı kabul eder ama hiç yanıt vermez.
  const sockets = new Set();
  let mailTried = false;
  const mail = net.createServer((s) => { mailTried = true; sockets.add(s); s.on('error', () => {}); });
  const mailPort = await listen(mail);
  const probe = net.createServer();
  const port = await listen(probe);
  await new Promise((r) => probe.close(r));

  const child = spawn(process.execPath, ['-r', path.join(__dirname, 'fixtures', 'fakeDb.js'), path.join(__dirname, '..', 'server.js')], {
    env: {
      ...process.env,
      RAILWAY_PUBLIC_DOMAIN: 'test.invalid', // yerel .env okunmasın
      MONGO_URI: 'mongodb://test.invalid/yok',
      JWT_SECRET: randomBytes(24).toString('hex'),
      SESSION_SECRET: randomBytes(24).toString('hex'),
      PORT: String(port),
      EMAIL_HOST: '127.0.0.1',
      EMAIL_PORT: String(mailPort),
      EMAIL_USER: 'test',
      EMAIL_PASS: 'test',
    },
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  t.after(() => { child.kill(); for (const s of sockets) s.destroy(); mail.close(); });

  const deadline = Date.now() + 15_000;
  let up = false;
  while (!up && Date.now() < deadline) {
    up = await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false);
    if (!up) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(up, `sunucu 15 saniyede açılmadı\n${log.slice(-1500)}`);
  while (!mailTried && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  assert.ok(mailTried, 'e-posta bağlantısı arka planda yine denenmeli');
});
