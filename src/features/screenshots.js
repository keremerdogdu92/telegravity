const { withPage } = require('../engine/cdp');
const { sendScreenshot } = require('../utils/telegram-helpers');

async function takeScreenshot(bot, chatId, config, caption = '📸 Antigravity Masaüstü Ekran Görüntüsü', deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const captureAndSend = deps.sendScreenshot || sendScreenshot;
  const threadOpts = deps.messageThreadId !== undefined ? { message_thread_id: deps.messageThreadId } : {};
  const res = await runWithPage(config, async (page) => {
    await captureAndSend(bot, chatId, page, caption, threadOpts);
    return { ok: true };
  });

  if (res?.error) {
    bot.sendMessage(chatId, `❌ **Hata:** ${res.error}`, { parse_mode: 'Markdown', ...threadOpts });
  }
}

module.exports = {
  takeScreenshot
};
