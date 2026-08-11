// src/features/response-lifecycle.js
// Coordinates one Telegram prompt with Antigravity's event-driven lifecycle and preserves visible activity/thought progress.

const { AgentStateObserver } = require('../engine/state-observer');
const { defaultSessionManager } = require('../engine/session-manager');
const { typeAndSend } = require('../engine/actions');
const { sendLongText } = require('../utils/telegram-helpers');
const { InteractionMessageTracker } = require('./interaction-messages');
const { TelegramMessageTracker } = require('../bot/message-tracker');

function buildLiveText(state, visibleThought = '') {
  const latest = state.latestAssistant;
  if (latest?.text) {
    const text = latest.text.length > 3000 ? `?\n${latest.text.slice(-3000)}` : latest.text;
    return `? Antigravity is responding\n\n${text}`;
  }
  if (latest?.thought?.live || visibleThought) {
    const header = latest?.thought?.header || 'Thinking';
    const detail = latest?.thought?.text || visibleThought;
    return `\uD83E\uDDE0 ${header}${detail ? `\n\n${detail.slice(-2400)}` : ''}`;
  }
  return `\u23F3 ${state.activityText || 'Antigravity is working'}`;
}

async function runPromptLifecycle(bot, context, config, text, deps = {}) {
  const sessionManager = deps.sessionManager || defaultSessionManager;
  const observer = deps.observer || new AgentStateObserver({ sessionManager });
  const sendAction = deps.sendAction || typeAndSend;
  const interactions = deps.interactions || new InteractionMessageTracker();
  const messageTracker = deps.messageTracker || new TelegramMessageTracker();
  const timeoutMs = deps.timeoutMs || 120000;
  const { chatId, messageThreadId } = context;
  const statusKey = `lifecycle:${chatId}:${messageThreadId || 0}:${Date.now()}`;
  const statusOptions = { message_thread_id: messageThreadId };
  await messageTracker.upsert(bot, chatId, statusKey, '\u23F3 Sending to Antigravity...', statusOptions);

  let baselineAssistantCount = null;
  let lastState = null;
  let lastLiveText = null;
  let visibleThought = '';
  let settled = false;
  let resolveCompletion;
  const completion = new Promise((resolve) => { resolveCompletion = resolve; });
  const finish = (result) => { if (!settled) { settled = true; resolveCompletion(result); } };

  await observer.start(config, async (state) => {
    lastState = state;
    const assistantCount = state.messages.filter((message) => message.role === 'assistant').length;
    if (baselineAssistantCount === null) { baselineAssistantCount = assistantCount; return; }
    const hasNewAssistant = assistantCount > baselineAssistantCount;
    if (state.latestAssistant?.thought?.live && state.latestAssistant.thought.text && state.latestAssistant.thought.text.length >= visibleThought.length) {
      visibleThought = state.latestAssistant.thought.text;
    }
    await interactions.publish(bot, context, state, { config, sessionManager });
    if (state.active || hasNewAssistant) {
      const liveText = buildLiveText(state, visibleThought);
      if (liveText !== lastLiveText && !settled) {
        lastLiveText = liveText;
        await messageTracker.upsert(bot, chatId, statusKey, liveText, statusOptions).catch(() => {});
      }
    }
    const waitingForInput = ['waiting_tool', 'waiting_question', 'waiting_approval'].includes(state.status);
    if (hasNewAssistant && !state.active && !waitingForInput && state.latestAssistant?.text) finish({ ok: true, state, text: state.latestAssistant.text, visibleThought });
  });

  try {
    const page = await sessionManager.getPage(config);
    const sendResult = await sendAction(page, text);
    if (!sendResult?.ok) finish({ ok: false, code: sendResult?.code || 'SEND_FAILED', error: sendResult?.message || 'Message could not be sent.' });
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ ok: false, code: 'RESPONSE_TIMEOUT', state: lastState, partial: lastState?.latestAssistant?.text || '', visibleThought }), timeoutMs));
    const result = await Promise.race([completion, timeout]);
    await observer.stop();
    await messageTracker.remove(bot, chatId, statusKey);
    if (result.ok && result.text) { await sendLongText(bot, chatId, result.text, { message_thread_id: messageThreadId }); return result; }
    const partial = result.partial ? `\n\nPartial response:\n${result.partial}` : '';
    await bot.sendMessage(chatId, `\u274C ${result.error || 'Antigravity response timed out.'}${partial}`, { message_thread_id: messageThreadId });
    return result;
  } catch (error) {
    await observer.stop().catch(() => {});
    await messageTracker.upsert(bot, chatId, statusKey, `\u274C Antigravity connection error: ${error.message}`, statusOptions).catch(() => {});
    return { ok: false, code: 'LIFECYCLE_FAILED', error: error.message };
  }
}

module.exports = { runPromptLifecycle, buildLiveText };
