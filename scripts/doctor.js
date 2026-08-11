// scripts/doctor.js
// Runs a sanitized local compatibility check without requiring Telegram credentials.

const path = require('path');
const net = require('net');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { defaultSessionManager } = require('../src/engine/session-manager');
const { detectCapabilities } = require('../src/engine/capabilities');

function portOpen(host, port, timeout = 700) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: Number(port) });
    const done = (value) => { socket.destroy(); resolve(value); };
    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function main() {
  const config = {
    cdpHost: process.env.CDP_HOST || '127.0.0.1',
    cdpPort: process.env.CDP_PORT || '9222'
  };
  console.log(`TeleGravity doctor`);
  console.log(`Node: ${process.version}`);
  console.log(`Platform: ${process.platform} ${process.arch}`);
  console.log(`Telegram token configured: ${process.env.TELEGRAM_BOT_TOKEN ? 'yes' : 'no'}`);
  console.log(`Allowed user configured: ${process.env.ALLOWED_USER_ID ? 'yes' : 'no'}`);
  console.log(`CDP endpoint: ${config.cdpHost}:${config.cdpPort}`);
  const reachable = await portOpen(config.cdpHost, config.cdpPort);
  console.log(`CDP reachable: ${reachable ? 'yes' : 'no'}`);
  if (!reachable) { process.exitCode = 1; return; }
  const health = await defaultSessionManager.health(config);
  console.log(`Antigravity renderer: ${health.ok ? 'connected' : 'failed'}`);
  if (!health.ok) { console.log(`Reason: ${health.error}`); process.exitCode = 1; return; }
  console.log(`Renderer title: ${health.title || '(untitled)'}`);
  const page = await defaultSessionManager.getPage(config);
  const caps = await detectCapabilities(page);
  for (const [name, value] of Object.entries(caps)) console.log(`${name}: ${typeof value === 'boolean' ? (value ? 'yes' : 'no') : value}`);
  defaultSessionManager.reset();
}

main().catch((error) => { console.error(`Doctor failed: ${error.message}`); process.exitCode = 1; });
