// src/features/response-lifecycle.js
// Coordinates Telegram prompts with Antigravity's semantic event-driven lifecycle, keeping progress summaries above full replies and watching for subagent follow-ups.

const { AgentStateObserver } = require('../engine/state-observer');
const { defaultSessionManager } = require('../engine/session-manager');
const { extractAgentState } = require('../engine/state-extractor');
const { typeAndSend } = require('../engine/actions');
const { sendLongText } = require('../utils/telegram-helpers');
const { InteractionMessageTracker } = require('./interaction-messages');
const { TelegramMessageTracker } = require('../bot/message-tracker');
const { CompletionDetector } = require('./completion-detector');
const { ProgressAccumulator, formatLiveProgress, formatFrozenSummary } = require('./progress-formatter');
const { checkBusyAndPrompt, drainQueuedPrompt } = require('./busy-guard');
const { syncPinnedStatus } = require('./pinned-status');

// Single passive follow-up observer so subagent/background wakeups are never missed (0% CPU when idle).
let activeFollowUpObserver = null;

async function stopFollowUpWatch() {
  if (!activeFollowUpObserver) return;
  const prev = activeFollowUpObserver;
  activeFollowUpObserver = null;
  await prev.stop().catch(() => {});
}

function buildLiveText(state, visibleThought = '') {
  const acc = new ProgressAccumulator(Date.now());
  if (visibleThought && !state?.latestAssistant?.thought?.text) {
    acc.thoughtPreview = visibleThought;
  }
  acc.update(state);
  return formatLiveProgress(acc.snapshot(Date.now()));
}

function startFollowUpWatch(bot, context, config, baselineState, deps = {}) {
  if (deps.skipFollowUpWatch) return;
  const sessionManager = deps.sessionManager || defaultSessionManager;
  const extract = deps.extractAgentState || extractAgentState;
  const { chatId, messageThreadId } = context;
  const statusOptions = messageThreadId !== undefined ? { message_thread_id: messageThreadId } : {};

  stopFollowUpWatch().then(async () => {
    const observer = new AgentStateObserver({ sessionManager, heartbeatMs: 20000 });
    activeFollowUpObserver = observer;

    const baseMessages = baselineState?.messages || [];
    const baseAssistants = baseMessages.filter((m) => m.role === 'assistant');
    let detector = new CompletionDetector({
      assistantCount: baseAssistants.length,
      latestAssistantId: baselineState?.latestAssistant?.id || null,
      latestAssistantText: baselineState?.latestAssistant?.text || ''
    });
    let accumulator = null;
    let tracker = new TelegramMessageTracker();
    let statusKey = null;
    let settleTimer = null;

    const clearSettle = () => {
      if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
    };

    await observer.start(config, async (state) => {
      if (activeFollowUpObserver !== observer) return;
      // Ignore if user switched to a different conversation
      if (baselineState?.conversationId && state.conversationId && state.conversationId !== baselineState.conversationId) {
        return;
      }
      const decision = detector.evaluate(state);
      if (decision.phase === 'WAITING_TURN') return;

      if (!accumulator) {
        accumulator = new ProgressAccumulator(Date.now());
        statusKey = `followup:${chatId}:${messageThreadId || 0}:${Date.now()}`;
      }
      accumulator.update(state);

      if (decision.phase === 'ACTIVE' || decision.phase === 'BLOCKED') {
        clearSettle();
        const liveText = formatLiveProgress(accumulator.snapshot(Date.now()));
        await tracker.upsert(bot, chatId, statusKey, liveText, statusOptions).catch(() => {});
        return;
      }

      if (decision.phase === 'SETTLING') {
        clearSettle();
        settleTimer = setTimeout(async () => {
          settleTimer = null;
          if (activeFollowUpObserver !== observer) return;
          const page = await sessionManager.getPage(config).catch(() => null);
          const fresh = page ? await extract(page).catch(() => state) : state;
          const recheck = detector.evaluate(fresh);
          if (recheck.phase !== 'SETTLING') return;

          accumulator.update(fresh);
          const frozen = formatFrozenSummary(accumulator.snapshot(Date.now()), { outcome: 'completed' });
          await tracker.flush(bot, chatId, statusKey, frozen, statusOptions).catch(() => {});
          const finalText = fresh.latestAssistant?.text || '';
          if (finalText) {
            await sendLongText(bot, chatId, finalText, statusOptions).catch(() => {});
          }

          // Reset baseline so subsequent follow-ups are also caught cleanly
          const nextAssistants = (fresh.messages || []).filter((m) => m.role === 'assistant');
          detector = new CompletionDetector({
            assistantCount: nextAssistants.length,
            latestAssistantId: fresh.latestAssistant?.id || null,
            latestAssistantText: finalText
          });
          accumulator = null;
          statusKey = null;

          // Dispatch any queued prompt waiting for this conversation
          const nextQueued = drainQueuedPrompt(fresh.conversationId);
          if (nextQueued) {
            setImmediate(() => {
              runPromptLifecycle(bot, { chatId: nextQueued.chatId, messageThreadId: nextQueued.messageThreadId }, nextQueued.config || config, nextQueued.text, { skipBusyCheck: true }).catch(() => {});
            });
          }
        }, decision.quietWindowMs);
      }
    }).catch(() => {});
  }).catch(() => {});
}

async function runPromptLifecycle(bot, context, config, text, deps = {}) {
  const sessionManager = deps.sessionManager || defaultSessionManager;
  const extract = deps.extractAgentState || extractAgentState;
  const sendAction = deps.sendAction || typeAndSend;
  const interactions = deps.interactions || new InteractionMessageTracker();
  const messageTracker = deps.messageTracker || new TelegramMessageTracker();
  const idleTimeoutMs = deps.idleTimeoutMs || deps.timeoutMs || 90000;
  const maxTurnTimeoutMs = deps.maxTurnTimeoutMs || 600000;
  const { chatId, messageThreadId } = context;
  const statusKey = `lifecycle:${chatId}:${messageThreadId || 0}:${Date.now()}`;
  const statusOptions = messageThreadId !== undefined ? { message_thread_id: messageThreadId } : {};

  await stopFollowUpWatch();

  let page;
  try {
    page = await sessionManager.getPage(config);
  } catch (error) {
    await bot.sendMessage(chatId, `❌ Antigravity connection error: ${error.message}`, statusOptions).catch(() => {});
    return { ok: false, code: 'CONNECTION_FAILED', error: error.message };
  }

  // Busy-conversation guard: only triggers if THIS active conversation is currently running
  if (!deps.skipBusyCheck) {
    const busyResult = await checkBusyAndPrompt(bot, context, config, text, page, deps);
    if (busyResult?.busy) {
      // Keep passive follow-up watch alive so queued prompts auto-dispatch when the active turn finishes!
      startFollowUpWatch(bot, context, config, busyResult.state, deps);
      return { ok: true, deferred: true, busyId: busyResult.busyId };
    }
  }

  // Capture clean baseline BEFORE sending the prompt
  const preState = deps.observer ? null : await extract(page).catch(() => null);
  const preAssistants = (preState?.messages || []).filter((m) => m.role === 'assistant');
  let baselineReady = Boolean(preState);
  let detector = new CompletionDetector({
    assistantCount: preAssistants.length,
    latestAssistantId: preState?.latestAssistant?.id || null,
    latestAssistantText: preState?.latestAssistant?.text || ''
  }, deps.detectorOptions || {});

  const accumulator = new ProgressAccumulator(Date.now());
  const observer = deps.observer || new AgentStateObserver({ sessionManager });

  await messageTracker.upsert(bot, chatId, statusKey, '⏳ Antigravity\'ye gönderiliyor...', statusOptions);

  let lastState = preState;
  let settled = false;
  let settleTimer = null;
  let idleTimer = null;
  let maxTimer = null;
  let resolveCompletion;
  const completion = new Promise((resolve) => { resolveCompletion = resolve; });

  const clearTimers = () => {
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }
  };

  const finish = (result) => {
    if (settled) return;
    settled = true;
    clearTimers();
    resolveCompletion(result);
  };

  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    if (settled) return;
    idleTimer = setTimeout(() => {
      finish({
        ok: false,
        code: 'RESPONSE_TIMEOUT',
        state: lastState,
        partial: lastState?.latestAssistant?.text || '',
        error: 'Antigravity uzun süredir yanıt vermedi (zaman aşımı).'
      });
    }, idleTimeoutMs);
  };

  resetIdleTimer();
  maxTimer = setTimeout(() => {
    finish({
      ok: false,
      code: 'MAX_TURN_TIMEOUT',
      state: lastState,
      partial: lastState?.latestAssistant?.text || '',
      error: 'Maksimum görev süresi doldu.'
    });
  }, maxTurnTimeoutMs);

  await observer.start(config, async (state) => {
    if (settled) return;
    lastState = state;

    if (!baselineReady) {
      baselineReady = true;
      const assistants = (state.messages || []).filter((m) => m.role === 'assistant');
      detector = new CompletionDetector({
        assistantCount: assistants.length,
        latestAssistantId: state.latestAssistant?.id || null,
        latestAssistantText: state.latestAssistant?.text || ''
      }, deps.detectorOptions || {});
      return;
    }

    resetIdleTimer();
    accumulator.update(state);
    await interactions.publish(bot, context, state, { config, sessionManager });

    const decision = detector.evaluate(state);

    if (decision.phase === 'BLOCKED') {
      if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; } // Pause idle timeout while waiting for user
      const liveText = formatLiveProgress(accumulator.snapshot(Date.now()));
      await messageTracker.upsert(bot, chatId, statusKey, liveText, statusOptions).catch(() => {});
      return;
    }

    if (decision.phase === 'ACTIVE') {
      if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
      const liveText = formatLiveProgress(accumulator.snapshot(Date.now()));
      await messageTracker.upsert(bot, chatId, statusKey, liveText, statusOptions).catch(() => {});
      return;
    }

    if (decision.phase === 'SETTLING') {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(async () => {
        settleTimer = null;
        if (settled) return;
        const fresh = await extract(page).catch(() => lastState) || lastState;
        lastState = fresh;
        accumulator.update(fresh);
        const recheck = detector.evaluate(fresh);
        if (recheck.phase !== 'SETTLING') return;
        finish({
          ok: true,
          state: fresh,
          text: fresh.latestAssistant?.text || '',
          visibleThought: accumulator.thoughtPreview
        });
      }, decision.quietWindowMs);
    }
  });

  try {
    const sendResult = await sendAction(page, text);
    if (!sendResult?.ok) {
      finish({ ok: false, code: sendResult?.code || 'SEND_FAILED', error: sendResult?.message || 'Message could not be sent.' });
    }
    const result = await completion;
    await observer.stop();

    if (result.ok) {
      const frozen = formatFrozenSummary(accumulator.snapshot(Date.now()), { outcome: 'completed' });
      await messageTracker.flush(bot, chatId, statusKey, frozen, statusOptions).catch(() => {});
      if (result.text) {
        await sendLongText(bot, chatId, result.text, statusOptions);
      }

      const pinSync = deps.syncPinnedStatus || (typeof bot.pinChatMessage === 'function' ? syncPinnedStatus : null);
      if (pinSync) {
        pinSync(
          bot,
          { chatId, messageThreadId: context.messageThreadId },
          config,
          { state: result.state, allowQuotaFetch: true }
        ).catch(() => {});
      }

      // Check if user queued a follow-up prompt while this turn was running
      const nextQueued = drainQueuedPrompt(result.state?.conversationId);
      if (nextQueued) {
        setImmediate(() => {
          runPromptLifecycle(bot, { chatId: nextQueued.chatId, messageThreadId: nextQueued.messageThreadId }, nextQueued.config || config, nextQueued.text, { skipBusyCheck: true }).catch(() => {});
        });
      } else {
        // Start 0%-CPU passive watch for subagent / background wakeups
        startFollowUpWatch(bot, context, config, result.state, deps);
      }
      return result;
    }

    const frozenErr = formatFrozenSummary(accumulator.snapshot(Date.now()), { outcome: 'timeout' });
    await messageTracker.flush(bot, chatId, statusKey, frozenErr, statusOptions).catch(() => {});
    const partial = result.partial ? `\n\nKısmi yanıt:\n${result.partial}` : '';
    await sendLongText(bot, chatId, `❌ ${result.error || 'Antigravity response timed out.'}${partial}`, statusOptions);
    startFollowUpWatch(bot, context, config, result.state || lastState, deps);
    return result;
  } catch (error) {
    clearTimers();
    await observer.stop().catch(() => {});
    await messageTracker.flush(bot, chatId, statusKey, `❌ Antigravity bağlantı hatası: ${error.message}`, statusOptions).catch(() => {});
    return { ok: false, code: 'LIFECYCLE_FAILED', error: error.message };
  }
}

module.exports = { runPromptLifecycle, buildLiveText, stopFollowUpWatch };
