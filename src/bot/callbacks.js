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

    // 5. Long Text Pagination Callback
    if (data.startsWith('show_')) {
      const cacheId = data.replace('show_', '');
      const { getCachedText, clearCachedText, sendLongText } = require('../utils/telegram-helpers');
      const remainingText = getCachedText(cacheId);
      if (remainingText) {
        clearCachedText(cacheId);
        bot.answerCallbackQuery(query.id, { text: 'Metnin kalanı getiriliyor...' });
        await sendLongText(bot, chatId, remainingText, {
          message_thread_id: query.message.message_thread_id
        });
      } else {
        bot.answerCallbackQuery(query.id, { text: 'Kalan metin zaman aşımına uğradı.' });
      }
      return;
    }

    // 6. Question Modal Callbacks (watcher.js tarafından gönderilen soru butonları)
    if (data.startsWith('q_single_')) {
      const optIndex = parseInt(data.replace('q_single_', ''), 10);
      const res = await withPage(config, async (page) => {
        return await page.evaluate((idx) => {
          const radios = Array.from(document.querySelectorAll('[role="dialog"] input[type="radio"], [class*="modal"] input[type="radio"]'));
          if (radios[idx]) {
            radios[idx].click();
            // Submit butonunu da tıkla
            const submitBtn = document.querySelector('[role="dialog"] button[type="submit"], [class*="modal"] button[type="submit"], [role="dialog"] button:last-child');
            if (submitBtn) submitBtn.click();
            return true;
          }
          return false;
        }, optIndex);
      });

      bot.answerCallbackQuery(query.id, { text: res.error ? 'Bağlantı hatası.' : 'Seçim yapıldı ✅' });
      if (!res.error) {
        bot.editMessageText(`✅ **Seçim yapıldı** (Seçenek ${optIndex + 1})`, {
          chat_id: chatId,
          message_id: query.message.message_id
        });
      }
      return;
    }

    if (data.startsWith('q_multi_')) {
      const optIndex = parseInt(data.replace('q_multi_', ''), 10);
      const res = await withPage(config, async (page) => {
        return await page.evaluate((idx) => {
          const checkboxes = Array.from(document.querySelectorAll('[role="dialog"] input[type="checkbox"], [class*="modal"] input[type="checkbox"]'));
          if (checkboxes[idx]) {
            checkboxes[idx].click();
            return true;
          }
          return false;
        }, optIndex);
      });

      bot.answerCallbackQuery(query.id, { text: res.error ? 'Bağlantı hatası.' : `Seçenek ${optIndex + 1} işaretlendi ☑️` });
      return;
    }

    if (data === 'q_submit') {
      const res = await withPage(config, async (page) => {
        return await page.evaluate(() => {
          const submitBtn = document.querySelector('[role="dialog"] button[type="submit"], [class*="modal"] button[type="submit"], [role="dialog"] button:last-child');
          if (submitBtn) {
            submitBtn.click();
            return true;
          }
          return false;
        });
      });

      bot.answerCallbackQuery(query.id, { text: res.error ? 'Bağlantı hatası.' : 'Yanıtlar gönderildi ✅' });
      if (!res.error) {
        bot.editMessageText('✅ **Yanıtlar masaüstüne gönderildi.**', {
          chat_id: chatId,
          message_id: query.message.message_id
        });
      }
      return;
    }

    if (data === 'q_skip') {
      const res = await withPage(config, async (page) => {
        return await page.evaluate(() => {
          const skipBtn = Array.from(document.querySelectorAll('[role="dialog"] button, [class*="modal"] button'))
            .find(b => (b.innerText || b.textContent || '').toLowerCase().includes('skip'));
          if (skipBtn) {
            skipBtn.click();
            return true;
          }
          return false;
        });
      });

      bot.answerCallbackQuery(query.id, { text: res.error ? 'Bağlantı hatası.' : 'Soru atlandı ⏭️' });
      if (!res.error) {
        bot.editMessageText('⏭️ **Soru atlandı.**', {
          chat_id: chatId,
          message_id: query.message.message_id
        });
      }
      return;
    }

    // 7. Project & Thread Callbacks
    if (data.startsWith('open_proj_') || data.startsWith('new_chat_in_') || data === 'back_to_projects' || data.startsWith('click_thread_')) {
      await handleProjectCallback(bot, query, config);
    }
  });
}

module.exports = {
  registerCallbacks
};
