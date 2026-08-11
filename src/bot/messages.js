// src/bot/messages.js
// Routes Telegram text and voice inputs through verified project navigation and the shared event-driven Antigravity response lifecycle.

const { withPage } = require('../engine/cdp');
const { openProject } = require('../engine/navigation');
const { handleVoiceMessage } = require('../features/voice');
const { getProjectForTopic } = require('../engine/topics');
const { runPromptLifecycle } = require('../features/response-lifecycle');

async function activateTopicProject(config, projectName) {
  if (!projectName) return { ok: true };
  return withPage(config, async (page) => openProject(page, projectName));
}

async function handleUserMessage(bot, msg, config) {
  const chatId = msg.chat.id;
  const targetProject = msg.message_thread_id ? getProjectForTopic(msg.message_thread_id) : null;
  if (targetProject) {
    const activation = await activateTopicProject(config, targetProject);
    if (activation?.error || activation?.ok === false) {
      await bot.sendMessage(chatId, `Project could not be selected: ${targetProject}`, { message_thread_id: msg.message_thread_id });
      return;
    }
  }

  if (msg.voice) {
    await handleVoiceMessage(bot, msg, config);
    return;
  }

  const text = msg.text;
  if (!text) return;
  await runPromptLifecycle(bot, { chatId, messageThreadId: msg.message_thread_id }, config, text);
}

module.exports = { handleUserMessage, activateTopicProject };
