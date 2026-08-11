// src/bot/messages.js
// Routes authorized Telegram text and voice inputs into Antigravity, using the event-driven response lifecycle for text conversations.

const { withPage } = require('../engine/cdp');
const { wait } = require('../engine/actions');
const { handleVoiceMessage } = require('../features/voice');
const { getProjectForTopic } = require('../engine/topics');
const { runPromptLifecycle } = require('../features/response-lifecycle');

async function activateTopicProject(config, projectName) {
  if (!projectName) return { ok: true };
  return await withPage(config, async (page) => {
    const clicked = await page.evaluate((pName) => {
      const items = Array.from(document.querySelectorAll('div, span, button, a'));
      const target = items.find((el) => (el.innerText || el.textContent || '').trim() === pName);
      if (!target) return false;
      target.click();
      return true;
    }, projectName);
    if (!clicked) return { ok: false, code: 'PROJECT_NOT_FOUND' };
    await wait(500);
    return { ok: true };
  });
}

async function handleUserMessage(bot, msg, config) {
  const chatId = msg.chat.id;

  if (msg.voice) {
    await handleVoiceMessage(bot, msg, config);
    return;
  }

  const text = msg.text;
  if (!text) return;

  const targetProject = msg.message_thread_id ? getProjectForTopic(msg.message_thread_id) : null;
  if (targetProject) {
    const activation = await activateTopicProject(config, targetProject);
    if (activation?.error || activation?.ok === false) {
      await bot.sendMessage(chatId, `❌ Project could not be selected: ${targetProject}`, {
        message_thread_id: msg.message_thread_id
      });
      return;
    }
  }

  await runPromptLifecycle(bot, {
    chatId,
    messageThreadId: msg.message_thread_id
  }, config, text);
}

module.exports = { handleUserMessage, activateTopicProject };
