const { withPage } = require('../engine/cdp');
const { sendScreenshot } = require('../utils/telegram-helpers');

async function takeScreenshot(bot, chatId, config, caption = '📸 Antigravity Masaüstü Ekran Görüntüsü') {
  const res = await withPage(config, async (page) => {
    await sendScreenshot(bot, chatId, page, caption);
  });

  if (res.error) {
    bot.sendMessage(chatId, `❌ **Hata:** ${res.error}`, { parse_mode: 'Markdown' });
  }
}

module.exports = {
  takeScreenshot
};
