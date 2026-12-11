// src/features/pinned-status.js
// Maintains a per-topic silently pinned live status message showing Context Window % and cached Quota limits.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { withPage } = require('../engine/cdp');
const { extractAgentState } = require('../engine/state-extractor');
const { getTopicContext } = require('../engine/topics');
const { fetchUsageSnapshot, progressBar } = require('./usage');
const logger = require('../utils/logger');

const DEFAULT_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const STATE_DIR = process.env.VITEST
  ? path.join(os.tmpdir(), 'telegravity-vitest', String(process.pid))
  : path.join(__dirname, '../../.telegravity');
const STATE_FILE = path.join(STATE_DIR, 'pinned-status.json');

const pinnedStore = new Map();
const inFlightScopes = new Map();
let quotaCache = { parsed: null, fetchedAt: 0 };

function scopeKey(chatId, messageThreadId) {
  return `${String(chatId)}:${messageThreadId !== undefined && messageThreadId !== null ? String(messageThreadId) : 'main'}`;
}

function loadPinnedStore() {
  pinnedStore.clear();
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    for (const [key, val] of Object.entries(raw.scopes || {})) {
      if (val && val.messageId) pinnedStore.set(key, val);
    }
  } catch (_) {}
}

function savePinnedStore() {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify({ version: 1, scopes: Object.fromEntries(pinnedStore.entries()) }, null, 2)
    );
  } catch (_) {}
}

function updateCachedQuota(parsed, fetchedAt = Date.now()) {
  if (!parsed) return;
  quotaCache = { parsed, fetchedAt };
}

function getCachedQuota() {
  return quotaCache;
}

function shortGroupLabel(name = '') {
  if (/gemini/i.test(name)) return 'Gemini';
  if (/claude/i.test(name)) return 'Claude';
  return name.replace(/\s*models$/i, '').trim() || name;
}

function shortLimitLabel(name = '') {
  if (/^5h/i.test(name)) return '5h';
  if (/^weekly/i.test(name)) return 'Haftalık';
  if (/^daily/i.test(name)) return 'Günlük';
  if (/^hourly/i.test(name)) return 'Saatlik';
  if (/^monthly/i.test(name)) return 'Aylık';
  return name.replace(/\s*limit$/i, '').trim() || name;
}

function formatCompactQuota(quota) {
  const groups = quota?.groups || [];
  if (!groups.length) return null;
  const parts = [];
  for (const group of groups) {
    const lims = (group.limits || [])
      .filter((l) => l.percentLeft !== null && l.percentLeft !== undefined)
      .map((l) => `\`${shortLimitLabel(l.name)} %${l.percentLeft}\``);
    if (lims.length) {
      parts.push(`${shortGroupLabel(group.name)} ${lims.join(' · ')}`);
    }
  }
  return parts.length ? parts.join(' | ') : null;
}

function formatClock(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function sanitizeInlineCode(value = '') {
  return String(value).replace(/[`\r\n]/g, ' ').trim();
}

function formatPinnedStatusMessage({
  topicLabel = null,
  conversationTitle = null,
  activeModel = null,
  contextUsage = null,
  quota = null,
  now = new Date()
} = {}) {
  const header = topicLabel ? `📌 *Canlı Durum — ${topicLabel}*` : '📌 *Canlı Durum*';
  const bodyLines = [header];

  if (conversationTitle) {
    const trimmed = conversationTitle.length > 52 ? `${conversationTitle.slice(0, 52)}…` : conversationTitle;
    bodyLines.push(`💬 *Sohbet:* \`${sanitizeInlineCode(trimmed)}\``);
  }
  if (activeModel) {
    bodyLines.push(`🧠 *Model:* \`${sanitizeInlineCode(activeModel)}\``);
  }
  if (Number.isFinite(contextUsage?.percent)) {
    const pct = contextUsage.percent;
    bodyLines.push(`🪟 *Context:* %${pct} \`[${progressBar(pct)}]\`${pct >= 80 ? ' ⚠️' : ''}`);
  } else {
    bodyLines.push('🪟 *Context:* _henüz ölçülmedi_');
  }

  const compactQuota = formatCompactQuota(quota);
  if (compactQuota) {
    bodyLines.push(`⚡ *Kota:* ${compactQuota}`);
  } else {
    bodyLines.push('⚡ *Kota:* _henüz okunmadı (🔄 Yenile)_');
  }

  const contentKey = bodyLines.join('\n');
  const text = `${contentKey}\n🕒 _Son güncelleme: ${formatClock(now)}_`;
  return { text, contentKey };
}

function buildReplyMarkup() {
  return {
    inline_keyboard: [[{ text: '🔄 Yenile', callback_data: 'status:pin:refresh' }]]
  };
}

function isMessageNotFoundError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('message to edit not found') || msg.includes('message_id_invalid') || msg.includes('message can\'t be edited');
}

function isNotModifiedError(err) {
  return String(err?.message || err || '').toLowerCase().includes('message is not modified');
}

async function syncPinnedStatus(bot, target = {}, config = {}, options = {}, deps = {}) {
  const chatId = target.chatId;
  const messageThreadId = target.messageThreadId;
  if (!chatId || !bot) return { ok: false, skipped: true };

  const key = scopeKey(chatId, messageThreadId);
  if (inFlightScopes.has(key)) return inFlightScopes.get(key);

  const task = (async () => {
    const cooldownMs = Number.isFinite(options.cooldownMs)
      ? options.cooldownMs
      : (Number(config.pinnedQuotaCooldownMs) || DEFAULT_QUOTA_COOLDOWN_MS);
    const topicCtx = messageThreadId ? getTopicContext(messageThreadId) : null;
    const topicLabel = options.topicLabel !== undefined
      ? options.topicLabel
      : (topicCtx?.projectName || (topicCtx?.type === 'standalone' ? 'Standalone' : null));
    const conversationTitle = options.conversationTitle !== undefined
      ? options.conversationTitle
      : (topicCtx?.activeConversationTitle || null);

    let activeModel = options.state?.activeModel || null;
    let contextUsage = options.state?.contextUsage || null;

    const nowMs = Date.now();
    const cacheStale = !quotaCache.parsed?.groups?.length || (nowMs - quotaCache.fetchedAt) >= cooldownMs;
    const shouldFetchQuota = Boolean(options.forceQuotaFetch) || (Boolean(options.allowQuotaFetch) && cacheStale);

    if (shouldFetchQuota) {
      const fetcher = deps.fetchUsageSnapshot || fetchUsageSnapshot;
      const snap = await fetcher(config, deps).catch(() => null);
      if (snap?.ok) {
        if (snap.parsed?.groups?.length) updateCachedQuota(snap.parsed, snap.fetchedAt || Date.now());
        if (snap.activeModel) activeModel = snap.activeModel;
        if (snap.contextUsage) contextUsage = snap.contextUsage;
      }
    } else if (!options.state && options.allowPassiveExtract) {
      const runWithPage = deps.withPage || withPage;
      const extract = deps.extractAgentState || extractAgentState;
      const st = await runWithPage(config, (page) => extract(page)).catch(() => null);
      if (st && !st.error) {
        if (st.activeModel) activeModel = st.activeModel;
        if (st.contextUsage) contextUsage = st.contextUsage;
      }
    }

    const { text, contentKey } = formatPinnedStatusMessage({
      topicLabel,
      conversationTitle,
      activeModel,
      contextUsage,
      quota: quotaCache.parsed
    });
    const replyMarkup = buildReplyMarkup();
    const saved = pinnedStore.get(key);
    const editMessageId = options.knownMessageId || saved?.messageId || null;

    if (editMessageId) {
      if (!options.forceEdit && saved?.lastContentKey === contentKey) {
        return { ok: true, skipped: true, messageId: editMessageId };
      }
      try {
        await bot.editMessageText(text, {
          chat_id: chatId,
          message_id: editMessageId,
          parse_mode: 'Markdown',
          reply_markup: replyMarkup
        });
        pinnedStore.set(key, { messageId: editMessageId, lastContentKey: contentKey, updatedAt: Date.now() });
        savePinnedStore();
        return { ok: true, edited: true, messageId: editMessageId };
      } catch (err) {
        if (isNotModifiedError(err)) {
          pinnedStore.set(key, { messageId: editMessageId, lastContentKey: contentKey, updatedAt: Date.now() });
          savePinnedStore();
          return { ok: true, skipped: true, messageId: editMessageId };
        }
        if (!isMessageNotFoundError(err)) {
          return { ok: false, error: err.message };
        }
        pinnedStore.delete(key);
        savePinnedStore();
      }
    }

    const sendOpts = {
      parse_mode: 'Markdown',
      reply_markup: replyMarkup,
      ...(messageThreadId !== undefined ? { message_thread_id: messageThreadId } : {})
    };
    let sent;
    try {
      sent = await bot.sendMessage(chatId, text, sendOpts);
    } catch (err) {
      logger.warn(`Pinned status Markdown send failed, retrying plain text: ${err.message}`);
      const { parse_mode, ...plainOpts } = sendOpts;
      sent = await bot.sendMessage(chatId, text.replace(/[*_`]/g, ''), plainOpts);
    }
    const newId = sent?.message_id;
    if (newId) {
      if (typeof bot.pinChatMessage === 'function') {
        await bot.pinChatMessage(chatId, newId, { disable_notification: true }).catch((err) => {
          logger.warn(`pinChatMessage failed: ${err.message}`);
        });
      }
      pinnedStore.set(key, { messageId: newId, lastContentKey: contentKey, updatedAt: Date.now() });
      savePinnedStore();
    }
    return { ok: true, created: true, messageId: newId || null };
  })();

  inFlightScopes.set(key, task);
  try {
    return await task;
  } finally {
    inFlightScopes.delete(key);
  }
}

async function refreshExistingPinnedStatus(bot, target = {}, config = {}, options = {}, deps = {}) {
  const key = scopeKey(target.chatId, target.messageThreadId);
  if (!pinnedStore.has(key)) return { ok: false, skipped: true };
  return syncPinnedStatus(bot, target, config, { ...options, allowQuotaFetch: false, forceEdit: true }, deps);
}

async function handlePinnedStatusCallback(bot, query, config, deps = {}) {
  const chatId = query?.message?.chat?.id;
  const messageThreadId = query?.message?.message_thread_id;
  const messageId = query?.message?.message_id;
  await bot.answerCallbackQuery(query.id, { text: '🔄 Yenileniyor...' }).catch(() => {});
  return syncPinnedStatus(
    bot,
    { chatId, messageThreadId },
    config,
    {
      knownMessageId: messageId,
      allowQuotaFetch: true,
      forceQuotaFetch: true,
      forceEdit: true
    },
    deps
  );
}

function resetPinnedStatusStateForTests() {
  pinnedStore.clear();
  inFlightScopes.clear();
  quotaCache = { parsed: null, fetchedAt: 0 };
  try { fs.unlinkSync(STATE_FILE); } catch (_) {}
}

loadPinnedStore();

module.exports = {
  DEFAULT_QUOTA_COOLDOWN_MS,
  formatPinnedStatusMessage,
  formatCompactQuota,
  syncPinnedStatus,
  refreshExistingPinnedStatus,
  handlePinnedStatusCallback,
  updateCachedQuota,
  getCachedQuota,
  resetPinnedStatusStateForTests
};
