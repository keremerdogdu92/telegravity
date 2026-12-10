// src/features/busy-guard.js
// Guards an actively running Antigravity conversation from accidental interruption by sending a screenshot + 3-button confirmation.

const crypto = require('crypto');
const { extractAgentState } = require('../engine/state-extractor');
const { sendScreenshot } = require('../utils/telegram-helpers');

const pendingBusyPrompts = new Map();
const queuedPrompts = new Map();

function queueKey(conversationId) {
  return conversationId || 'default';
}

function enqueuePrompt(conversationId, item) {
  const key = queueKey(conversationId);
  const list = queuedPrompts.get(key) || [];
  list.push(item);
  queuedPrompts.set(key, list);
}

function drainQueuedPrompt(conversationId) {
  const key = queueKey(conversationId);
  const list = queuedPrompts.get(key);
  if (!list || list.length === 0) return null;
  const next = list.shift();
  if (list.length === 0) queuedPrompts.delete(key);
  return next;
}

async function checkBusyAndPrompt(bot, context, config, text, page, deps = {}) {
  const extract = deps.extractAgentState || extractAgentState;
  const captureShot = deps.sendScreenshot || sendScreenshot;
  const state = await extract(page).catch(() => null);
  if (!state?.active) {
    return { busy: false, state };
  }

  const busyId = crypto.randomBytes(4).toString('hex');
  const { chatId, messageThreadId } = context;
  pendingBusyPrompts.set(busyId, {
    chatId,
    messageThreadId,
    text,
    config,
    conversationId: state.conversationId || null,
    createdAt: Date.now()
  });

  // Clean up old stale entries (> 15 min)
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [id, entry] of pendingBusyPrompts.entries()) {
    if (entry.createdAt < cutoff) pendingBusyPrompts.delete(id);
  }

  const threadOpts = messageThreadId !== undefined ? { message_thread_id: messageThreadId } : {};
  const activity = state.activityText || 'Aktif görev devam ediyor';

  await captureShot(bot, chatId, page, `📸 Şu anki durum (${activity})`, threadOpts).catch(() => {});

  const preview = text.length > 160 ? `${text.slice(0, 160)}…` : text;
  await bot.sendMessage(
    chatId,
    `⚠️ **Bu konuşma şu an çalışıyor**\n⚙️ Durum: \`${activity}\`\n\n📝 Mesajın: _${preview}_\n\nNe yapalım?`,
    {
      parse_mode: 'Markdown',
      ...threadOpts,
      reply_markup: {
        inline_keyboard: [[
          { text: '📨 Yine de Gönder', callback_data: `busy:send:${busyId}` },
          { text: '⏳ Bitince Gönder', callback_data: `busy:queue:${busyId}` },
          { text: '❌ İptal', callback_data: `busy:cancel:${busyId}` }
        ]]
      }
    }
  );

  return { busy: true, busyId, state };
}

async function handleBusyCallback(bot, query, config, deps = {}) {
  const data = query.data || '';
  const [, action, busyId] = data.split(':');
  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;
  const item = pendingBusyPrompts.get(busyId);

  if (!item) {
    await bot.answerCallbackQuery(query.id, { text: 'Bu onay kartı zaman aşımına uğradı.' }).catch(() => {});
    return { ok: false, code: 'BUSY_EXPIRED' };
  }
  pendingBusyPrompts.delete(busyId);

  if (action === 'cancel') {
    await bot.answerCallbackQuery(query.id, { text: 'İptal edildi.' }).catch(() => {});
    await bot.editMessageText('❌ Mesaj iptal edildi, çalışan iş bölünmedi.', { chat_id: chatId, message_id: messageId }).catch(() => {});
    return { ok: true, action: 'cancel' };
  }

  if (action === 'queue') {
    enqueuePrompt(item.conversationId, item);
    await bot.answerCallbackQuery(query.id, { text: 'Sıraya alındı.' }).catch(() => {});
    await bot.editMessageText('⏳ Mesaj sıraya alındı — mevcut işlem bittiğinde otomatik gönderilecek.', { chat_id: chatId, message_id: messageId }).catch(() => {});
    return { ok: true, action: 'queue' };
  }

  if (action === 'send') {
    await bot.answerCallbackQuery(query.id, { text: 'Gönderiliyor...' }).catch(() => {});
    await bot.editMessageText('📨 Mesaj gönderiliyor...', { chat_id: chatId, message_id: messageId }).catch(() => {});
    const runLifecycle = deps.runPromptLifecycle || require('./response-lifecycle').runPromptLifecycle;
    await runLifecycle(bot, { chatId: item.chatId, messageThreadId: item.messageThreadId }, config || item.config, item.text, { skipBusyCheck: true });
    return { ok: true, action: 'send' };
  }

  return { ok: false, code: 'UNKNOWN_BUSY_ACTION' };
}

module.exports = { checkBusyAndPrompt, handleBusyCallback, enqueuePrompt, drainQueuedPrompt };
