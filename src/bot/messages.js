// src/bot/messages.js
// Routes Telegram input through the workspace topic context and shared response lifecycle.

const { withPage } = require('../engine/cdp');
const { openProject, openConversation } = require('../engine/navigation');
const { handleVoiceMessage } = require('../features/voice');
const { getTopicContext } = require('../engine/topics');
const { runPromptLifecycle } = require('../features/response-lifecycle');

async function activateTopicContext(config, context) {
  if (!context) return { ok: true };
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

async function handleUserMessage(bot, msg, config) {
  const chatId = msg.chat.id;
  const context = msg.message_thread_id ? getTopicContext(msg.message_thread_id) : null;
  if (context && !context.activeConversationId) {
    const label = context.type === 'project' ? 'project' : 'standalone';
    await bot.sendMessage(chatId, 'Select a conversation with /conversations or start one with /new before sending a prompt in this ' + label + ' topic.', { message_thread_id: msg.message_thread_id });
    return;
  }
  const activation = await activateTopicContext(config, context);
  if (activation?.error || activation?.ok === false) {
    await bot.sendMessage(chatId, `Topic context could not be activated: ${activation?.error || activation?.code || 'unknown error'}`, { message_thread_id: msg.message_thread_id });
    return;
  }
  if (msg.voice) {
    await handleVoiceMessage(bot, msg, config);
    return;
  }
  const text = msg.text;
  if (!text) return;
  await runPromptLifecycle(bot, { chatId, messageThreadId: msg.message_thread_id }, config, text);
}

module.exports = { handleUserMessage, activateTopicContext };
