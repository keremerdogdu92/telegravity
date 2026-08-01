const { handleProjectCallback } = require('../features/projects');
const { changeModel } = require('../features/models');
const { viewArtifact, proceedArtifact } = require('../features/artifacts');
const { clickButtonByIndex } = require('../engine/actions');
const { withPage } = require('../engine/cdp');

function registerCallbacks(bot, config) {
  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const userId = query.from.id.toString();

    if (userId !== config.allowedUserId) {
      bot.answerCallbackQuery(query.id, { text: 'Yetkisiz işlem.' });
      return;
    }

    const data = query.data;

    // 1. Approval Callback
    if (data.startsWith('approve_')) {
      const btnIndex = parseInt(data.replace('approve_', ''), 10);
      const res = await withPage(config, async (page) => {
        return await clickButtonByIndex(page, btnIndex);
      });

      if (!res.error) {
        bot.answerCallbackQuery(query.id, { text: 'Onay masaüstüne iletildi ✅' });
        bot.editMessageText('✅ **Onay masaüstü uygulamasına iletildi.**', {
          chat_id: chatId,
          message_id: query.message.message_id
        });
      } else {
        bot.answerCallbackQuery(query.id, { text: 'Masaüstü bağlantısı yok.' });
      }
      return;
    }

    // 2. Model Callback
    if (data.startsWith('model_')) {
      const targetModelKey = data.replace('model_', '');
      await changeModel(bot, query, config, targetModelKey);
      return;
    }

    // 3. Artifact Callbacks
    if (data.startsWith('art_view_')) {
      const idx = parseInt(data.replace('art_view_', ''), 10);
      bot.answerCallbackQuery(query.id, { text: 'Artifact yükleniyor...' });
      await viewArtifact(bot, chatId, idx);
      return;
    }

    if (data === 'art_proceed') {
      bot.answerCallbackQuery(query.id, { text: 'Proceed komutu gönderiliyor...' });
      await proceedArtifact(bot, chatId, config);
      return;
    }

    // 4. Project & Thread Callbacks
    if (data.startsWith('open_proj_') || data.startsWith('new_chat_in_') || data === 'back_to_projects' || data.startsWith('click_thread_')) {
      await handleProjectCallback(bot, query, config);
    }
  });
}

module.exports = {
  registerCallbacks
};
