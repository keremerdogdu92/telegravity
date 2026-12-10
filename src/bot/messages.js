// src/bot/messages.js
// Routes Telegram input through the workspace topic context and shared response lifecycle.

const { withPage } = require('../engine/cdp');
const { openProject, openConversation, discoverNavigation } = require('../engine/navigation');
const { handleVoiceMessage } = require('../features/voice');
const { handleMediaMessage } = require('../features/attachments');
const { getTopicContext, setActiveConversation } = require('../engine/topics');
const { runPromptLifecycle } = require('../features/response-lifecycle');
const { getControlState } = require('../engine/control-state');

async function activateTopicContext(config, context) {
  if (!context) return { ok: true };
  if (context.pendingNewConversation) {
    return withPage(config, async (page) => {
      const ready = await page.evaluate((expectedProject) => {
        const composer = document.querySelector('[contenteditable="true"][aria-label="Message input"]');
        const project = document.querySelector('[data-testid="project-selector-trigger"]')?.textContent?.trim() || null;
        if (!composer) return { ok: false, code: 'NEW_CONVERSATION_COMPOSER_NOT_FOUND' };
        if (expectedProject && project && project !== expectedProject) return { ok: false, code: 'NEW_CONVERSATION_PROJECT_MISMATCH' };
        return { ok: true };
      }, context.type === 'project' ? context.projectName : null);
      return ready;
    });
  }
  return withPage(config, async (page) => {
    if (context.type === 'project') {
      const projectResult = await openProject(page, context.projectName);
      if (!projectResult?.ok) return projectResult;
    }
    if (context.activeConversationId) {
      const conversationResult = await openConversation(page, context.activeConversationId);
      if (!conversationResult?.ok) return conversationResult;
    }
    return { ok: true };
  });
}

async function handleUserMessage(bot, msg, config, deps = {}) {
  const chatId = msg.chat.id;
  const controlState = deps.getControlState || getControlState;
  if (controlState().paused) {
    await bot.sendMessage(chatId, 'TeleGravity is paused. Use /resume to accept new prompts again.', { message_thread_id: msg.message_thread_id });
    return;
  }
  const context = msg.message_thread_id ? getTopicContext(msg.message_thread_id) : null;
  if (context && !context.activeConversationId && !context.pendingNewConversation) {
    const label = context.type === 'project' ? 'project' : 'standalone';
    await bot.sendMessage(chatId, 'Select a conversation with /conversations or start one with /new before sending a prompt in this ' + label + ' topic.', { message_thread_id: msg.message_thread_id });
    return;
  }
  const activation = await activateTopicContext(config, context);
  if (activation?.error || activation?.ok === false) {
    await bot.sendMessage(chatId, `Topic context could not be activated: ${activation?.error || activation?.code || 'unknown error'}`, { message_thread_id: msg.message_thread_id });
    return;
  }
  if (msg.voice) await handleVoiceMessage(bot, msg, config);
  else if (msg.photo || msg.document) await handleMediaMessage(bot, msg, config);
  else {
    const text = msg.text;
    if (!text) return;
    await runPromptLifecycle(bot, { chatId, messageThreadId: msg.message_thread_id }, config, text);
  }
  if (context?.pendingNewConversation && msg.message_thread_id) {
    const navigation = await withPage(config, async (page) => discoverNavigation(page));
    const selected = navigation?.conversations?.find((item) => item.selected) || null;
    if (selected) setActiveConversation(msg.message_thread_id, selected);
  }
}

module.exports = { handleUserMessage, activateTopicContext };
