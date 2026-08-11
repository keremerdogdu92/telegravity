// src/engine/cdp.js
// Provides the compatibility CDP access API while delegating connection lifecycle management to the persistent session manager.

const { defaultSessionManager } = require('./session-manager');

function connectionError(config, detail) {
  const suffix = detail ? ` ${detail}` : '';
  return `Antigravity masaüstü uygulamasına bağlanılamadı (Port: ${config.cdpPort}). Uygulamanın uzaktan kumanda modunda açık olduğundan emin olun.${suffix}`;
}

async function getPage(config) {
  try {
    const page = await defaultSessionManager.getPage(config);
    return { browser: defaultSessionManager.browser, page };
  } catch (err) {
    return { error: connectionError(config, err?.message) };
  }
}

async function withPage(config, callback) {
  const res = await getPage(config);
  if (res.error) return { error: res.error };

  try {
    return await callback(res.page, res.browser);
  } catch (err) {
    if (res.page?.isClosed?.()) defaultSessionManager.reset();
    return { error: err?.message || String(err) };
  }
}

async function getConnectionHealth(config) {
  return defaultSessionManager.health(config);
}

function resetConnection() {
  defaultSessionManager.reset();
}

module.exports = { getPage, withPage, getConnectionHealth, resetConnection };
