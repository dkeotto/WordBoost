const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'smokeBoot.js');

test('uygulama gerçek bağımlılıklarla açılabiliyor ve API yanıt veriyor', () => {
  const res = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    timeout: 60000,
    env: { ...process.env, SMOKE_PORT: '31338' },
  });

  const out = (res.stdout || '') + (res.stderr || '');
  assert.strictEqual(res.status, 0, `smoke çıkış kodu ${res.status}\n${out}`);
  assert.match(out, /\[smoke\] BOOT OK/, `smoke başarılı işaret bulunamadı\n${out}`);
});
