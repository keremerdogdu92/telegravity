// src/features/response-lifecycle.js
// Coordinates one Telegram prompt with Antigravity's event-driven agent lifecycle, streaming visible activity and returning the verified final response.

const { AgentStateObserver } = require('../engine/state-observer');
const { defaultSessionManager } = require('../engine/session-manager');
const { typeAndSend } = require('../engine/actions');
const { sendLongText } = require('../utils/telegram-helpers');

function buildLiveText(state) {
  const latest = state.latestAssistant;
  if (latest?.text) {
    const text = latest.text.length > 3000 ? `…\n${latest.text.slice(-3000)}` : latest.text;
    return `⚡ Antigravity is responding\n\n${text}`;
  }
  if (latest?.thought?.live) {
    const detail = latest.thought.text ? `\n\n${latest.thought.text.slice(-2400)}` : '';
    return `🧠 ${latest.thought.header}${detail}`;
  }
  return `⏳ ${state.activityText || 'Antigravity is working'}`;
}

async function runPromptLifecycle(bot, context, config, text, deps = {}) {
  const sessionManager = deps.sessionManager || defaultSessionManager;
  const observer = deps.observer || new AgentStateObserver({ sessionManager });
  const sendAction = deps.sendAction || typeAndSend;
  const timeoutMs = deps.timeoutMs || 120000;
  const { chatId, messageThreadId } = context;

  const statusMsg = await bot.sendMessage(chatId, '⏳ Sending to Antigravity...', {
    message_thread_id: messageThreadId
  });

  let baselineAssistantCount = null;
  let lastState = null;
  let lastLiveText = null;
  let settled = false;
  let resolveCompletion;
  const completion = new Promise((resolve) => { resolveCompletion = resolve; });

  const finish = (result) => {
    if (settled) return;
    settled = true;
    resolveCompletion(result);
  };

  await observer.start(config, async (state) => {
    lastState = state;
    const assistantCount = state.messages.filter((message) => message.role === 'assistant').length;
    if (baselineAssistantCount === null) {
      baselineAssistantCount = assistantCount;
      return;
    }

    const hasNewAssistant = assistantCount > baselineAssistantCount;
    if (state.active || hasNewAssistant) {
      const liveText = buildLiveText(state);
      if (liveText !== lastLiveText && !settled) {
        lastLiveText = liveText;
        await bot.editMessageText(liveText, {
          chat_id: chatId,
          message_id: statusMsg.message_id,
          message_thread_id: messageThreadId
        }).catch(() => {});
      }
    }

    if (hasNewAssistant && !state.active && state.latestAssistant?.text) {
      finish({ ok: true, state, text: state.latestAssistant.text });
    }
  });

  try {
    const page = await sessionManager.getPage(config);
    const sendResult = await sendAction(page, text);
    if (!sendResult?.ok) {
      finish({ ok: false, code: sendResult?.code || 'SEND_FAILED', error: sendResult?.message || 'Message could not be sent.' });
    }

    const timeout = new Promise((resolve) => {
      setTimeout(() => resolve({ ok: false, code: 'RESPONSE_TIMEOUT', state: lastState, partial: lastState?.latestAssistant?.text || '' }), timeoutMs);
    });
    const result = await Promise.race([completion, timeout]);

    await observer.stop();
    await bot.deleteMessage(chatId, statusMsg.message_id).catch(() => {});

    if (result.ok && result.text) {
      await sendLongText(bot, chatId, result.text, { message_thread_id: messageThreadId });
      return result;
    }

    const partial = result.partial ? `\n\nPartial response:\n${result.partial}` : '';
    await bot.sendMessage(chatId, `❌ ${result.error || 'Antigravity response timed out.'}${partial}`, {
      message_thread_id: messageThreadId
    });
    return result;
  } catch (error) {
    await observer.stop().catch(() => {});
    await bot.editMessageText(`❌ Antigravity connection error: ${error.message}`, {
      chat_id: chatId,
      message_id: statusMsg.message_id,
      message_thread_id: messageThreadId
    }).catch(() => {});
    return { ok: false, code: 'LIFECYCLE_FAILED', error: error.message };
  }
}

module.exports = { runPromptLifecycle, buildLiveText };
