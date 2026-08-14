// scripts/check-repo.js
// Fast CI sanity checks that require no Telegram/CDP secrets.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const required = ['README.md', '.env.example', 'LICENSE', 'src/index.js', 'scripts/doctor.js'];
const failures = [];

for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) failures.push(`missing required file: ${file}`);
}

let tracked = [];
try {
  tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
} catch {
  failures.push('git ls-files failed');
}

if (tracked.includes('.env')) failures.push('.env must never be tracked');
const forbidden = [/CDP_PORT=9222/, /remote-debugging-port=9222/, /C:\\Users\\[^<]/];
const scanned = tracked.filter((name) => name !== 'scripts/check-repo.js' && /\.(js|md|json|ps1|bat|yml|yaml)$/.test(name));
for (const file of scanned) {
  let text = '';
  try { text = fs.readFileSync(path.join(root, file), 'utf8'); } catch { continue; }
  for (const pattern of forbidden) if (pattern.test(text)) failures.push(`${file}: legacy/private path pattern ${pattern}`);
}

if (failures.length) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  process.exit(1);
}
console.log(`OK repository sanity checks (${tracked.length} tracked files)`);
