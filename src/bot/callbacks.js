// src/bot/callbacks.js
// Routes authorized Telegram callbacks through stable interaction identities and rejects stale legacy cards instead of guessing DOM targets.

const { handleProjectCallback } = require('../features/projects');
const { changeModel } = require('../features/models');
const { viewArtifact, proceedArtifact } = require('../features/artifacts');
const { activateApproval, activateQuestionAction, activateToolAction } = require('../engine/interactions');
const { getInteraction, deleteInteraction } = require('../engine/interaction-registry');
const { withPage } = require('../engine/cdp');
const { showTopicDashboard } = require('../features/topic-dashboard');
const { listTopicConversations, startNewConversation } = require('../features/projects');
const { showAgents, showInbox } = require('../features/dashboard');
const { pausePrompts, resumePrompts } = require('../engine/control-state');
const { stopExecution } = require('../engine/actions');
const { handleBusyCallback } = require('../features/busy-guard');
const { handleUpdateCommand } = require('../features/updater');
const { handlePinnedStatusCallback } = require('../features/pinned-status');

function registerCallbacks(bot, config) {
  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const userId = query.from.id.toString();
    if (userId !== config.allowedUserId) {
      await bot.answerCallbackQuery(query.id, { text: 'Yetkisiz i\u015Flem.' });
      return;
    }

    const data = query.data || '';
    if (data.startsWith('topic:')) {
      const action = data.slice('topic:'.length);
      const msg = query.message;
      if (action === 'dashboard') {
        await showTopicDashboard(bot, msg, config, msg.message_id);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        return;
      }
      if (action === 'conversations') {
        await listTopicConversations(bot, msg, config);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        return;
      }
      if (action === 'new') {
        await startNewConversation(bot, msg, config);
        await bot.answerCallbackQuery(query.id, { text: 'New conversation opened.' }).catch(() => {});
        return;
      }
      if (action === 'agents' || action === 'agents-refresh') {
        await showAgents(bot, chatId, config, { message_thread_id: msg.message_thread_id, supervisorOffset: 0 }, action.endsWith('refresh') ? msg.message_id : null);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        return;
      }
      if (action.startsWith('agents-page:')) {
        const offset = Math.max(0, Number(action.split(':')[1] || 0));
        await showAgents(bot, chatId, config, { message_thread_id: msg.message_thread_id, supervisorOffset: offset }, msg.message_id);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        return;
      }
      if (action === 'inbox' || action === 'inbox-refresh') {
        await showInbox(bot, chatId, config, { message_thread_id: msg.message_thread_id }, action.endsWith('refresh') ? msg.message_id : null);
        await bot.answerCallbackQuery(query.id).catch(() => {});
        return;
      }
      if (action === 'control-pause' || action === 'control-resume') {
        if (action === 'control-pause') pausePrompts(); else resumePrompts();
        await showTopicDashboard(bot, msg, config, msg.message_id);
        await bot.answerCallbackQuery(query.id, { text: action === 'control-pause' ? 'TeleGravity paused.' : 'TeleGravity resumed.' }).catch(() => {});
        return;
      }
      if (action === 'control-stop') {
        const res = await withPage(config, async (page) => stopExecution(page));
        const ok = !res?.error && res?.ok === true;
        await bot.answerCallbackQuery(query.id, { text: ok ? 'Stop sent to Antigravity.' : 'No stoppable execution is visible.' }).catch(() => {});
        return;
      }
    }

    if (data.startsWith('approval:')) {
      const interactionId = data.slice('approval:'.length);
      const res = await withPage(config, async (page) => activateApproval(page, interactionId));
      const ok = !res?.error && res?.ok === true;
      await bot.answerCallbackQuery(query.id, { text: ok ? 'Approval sent to Antigravity.' : 'Approval is stale or no longer available.' });
      if (ok) await bot.editMessageText('Approval sent to Antigravity.', { chat_id: chatId, message_id: query.message.message_id }).catch(() => {});
      return;
    }

    if (data.startsWith('tool:')) {
      const [, toolId, action] = data.split(':');
      const interaction = getInteraction(toolId);
      if (!interaction || interaction.type !== 'tool') {
        await bot.answerCallbackQuery(query.id, { text: 'This tool request is stale.' });
        return;
      }
      const res = await withPage(config, async (page) => activateToolAction(page, interaction, action));
      const ok = !res?.error && res?.ok === true;
      await bot.answerCallbackQuery(query.id, { text: ok ? `${action === 'run' ? 'Run' : 'Skip'} sent to Antigravity.` : 'Tool request changed or expired.' });
      if (ok) {
        deleteInteraction(toolId);
        await bot.editMessageText(action === 'run' ? 'Command approved for execution.' : 'Command skipped.', { chat_id: chatId, message_id: query.message.message_id }).catch(() => {});
      }
      return;
    }

    if (data.startsWith('question:')) {
      const [, questionId, action, rawIndex] = data.split(':');
      const interaction = getInteraction(questionId);
      if (!interaction) {
        await bot.answerCallbackQuery(query.id, { text: 'This question is stale.' });
        return;
      }
      const optionIndex = rawIndex === undefined ? null : Number(rawIndex);
      const res = await withPage(config, async (page) => activateQuestionAction(page, interaction, action, optionIndex));
      const ok = !res?.error && res?.ok === true;
      await bot.answerCallbackQuery(query.id, { text: ok ? 'Selection sent to Antigravity.' : 'Question changed or is no longer available.' });
      if (ok && action !== 'multi') {
        deleteInteraction(questionId);
        await bot.editMessageText(action === 'skip' ? 'Question skipped.' : 'Answer sent to Antigravity.', { chat_id: chatId, message_id: query.message.message_id }).catch(() => {});
      }
      return;
    }

    if (data.startsWith('model_')) {
      await changeModel(bot, query, config, data.replace('model_', ''));
      return;
    }
    if (data.startsWith('art_view_')) {
      await bot.answerCallbackQuery(query.id, { text: 'Artifact y?kleniyor...' });
      await viewArtifact(bot, chatId, Number(data.replace('art_view_', '')));
      return;
    }
    if (data === 'art_proceed') {
      await bot.answerCallbackQuery(query.id, { text: 'Proceed komutu g?nderiliyor...' });
      await proceedArtifact(bot, chatId, config);
      return;
    }
    if (data === 'status:pin:refresh') {
      await handlePinnedStatusCallback(bot, query, config);
      return;
    }

    if (data === 'update:apply') {
      await bot.answerCallbackQuery(query.id, { text: 'Güncelleme başlatılıyor...' }).catch(() => {});
      await handleUpdateCommand(bot, chatId, config, { message_thread_id: query.message.message_thread_id });
      return;
    }

    if (data.startsWith('busy:')) {
      await handleBusyCallback(bot, query, config);
      return;
    }

    if (data.startsWith('show_')) {
      const { getCachedText, clearCachedText, sendLongText } = require('../utils/telegram-helpers');
      const cacheId = data.replace('show_', '');
      const remainingText = getCachedText(cacheId);
      if (!remainingText) {
        await bot.answerCallbackQuery(query.id, { text: 'Yeni sürümde uzun yanıtlar artık otomatik tam gönderiliyor.' });
        return;
      }
      clearCachedText(cacheId);
      await bot.answerCallbackQuery(query.id, { text: 'Metnin kalanı getiriliyor...' });
      await sendLongText(bot, chatId, remainingText, { message_thread_id: query.message.message_thread_id });
      return;
    }

    if (data.startsWith('nav:') || data.startsWith('open_proj_') || data.startsWith('new_chat_in_') || data === 'back_to_projects' || data.startsWith('click_thread_')) {
      await handleProjectCallback(bot, query, config);
      return;
    }

    if (data.startsWith('approve_') || data.startsWith('q_')) {
      await bot.answerCallbackQuery(query.id, { text: 'This card is outdated. Send /inbox or retry the request.' });
      return;
    }

    await bot.answerCallbackQuery(query.id, { text: 'Unknown or expired action.' }).catch(() => {});
  });
}

module.exports = { registerCallbacks };
