// src/engine/interaction-registry.js
// Stores short-lived interaction metadata so Telegram callbacks can verify the active Antigravity control before acting.

const entries = new Map();
const TTL_MS = 10 * 60 * 1000;

function setInteraction(id, payload) {
  entries.set(id, { payload, expiresAt: Date.now() + TTL_MS });
}

function getInteraction(id) {
  const entry = entries.get(id);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    entries.delete(id);
    return null;
  }
  return entry.payload;
}

function deleteInteraction(id) { entries.delete(id); }

module.exports = { setInteraction, getInteraction, deleteInteraction };
