// scripts/release-check.js
// Local release gate. Runs only sanitized checks and never prints credential values.
const { spawnSync, execFileSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npm = 'npm';

function run(label, command, args) {
  console.log(`\n=== ${label} ===`);
  const isWindowsNpm = process.platform === 'win32' && command === 'npm';
  const executable = isWindowsNpm ? (process.env.ComSpec || 'cmd.exe') : command;
  const finalArgs = isWindowsNpm ? ['/d', '/s', '/c', 'npm', ...args] : args;
  const result = spawnSync(executable, finalArgs, { cwd: root, stdio: 'inherit', env: process.env });
  if (result.error) throw new Error(`${label} could not start: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${label} failed with exit code ${result.status ?? 'unknown'}`);
}

function main() {
  run('REPOSITORY SANITY', npm, ['run', 'check']);
  run('TESTS', npm, ['test']);
  run('SECURITY AUDIT', npm, ['audit', '--audit-level=high']);
  run('ENTRYPOINT SYNTAX', process.execPath, ['--check', path.join(root, 'src', 'index.js')]);
  if (!process.argv.includes('--no-doctor')) run('LIVE DOCTOR', process.execPath, [path.join(root, 'scripts', 'doctor.js')]);

  if (process.argv.includes('--strict')) {
    const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
    if (status) throw new Error('Working tree is not clean.');
  }
  console.log('\nTeleGravity release checks passed.');
}

try { main(); } catch (error) { console.error(`\nRelease check failed: ${error.message}`); process.exitCode = 1; }
