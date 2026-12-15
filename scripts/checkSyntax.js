/**
 * Tüm backend JS dosyalarında `node --check` çalıştırır.
 * Frontend (JSX) hariç: kök, src/, scripts/, tests/.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.join(__dirname, '..');
const roots = ['src', 'scripts', 'tests'];

function collect(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
}

const files = [];
for (const f of fs.readdirSync(repoRoot)) {
  if (f.endsWith('.js')) files.push(path.join(repoRoot, f));
}
for (const r of roots) collect(path.join(repoRoot, r), files);

let failed = 0;
for (const file of files) {
  const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (res.status !== 0) {
    failed++;
    console.error(`[checkSyntax] FAIL ${path.relative(repoRoot, file)}`);
    if (res.stderr) console.error(res.stderr.trim());
  }
}

console.log(`[checkSyntax] ${files.length - failed}/${files.length} dosya OK`);
process.exit(failed ? 1 : 0);
