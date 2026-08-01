const { withPage } = require('../engine/cdp');
const selectors = require('../engine/selectors');

async function showModelSelector(bot, chatId, config) {
  const activeModel = await withPage(config, async (page) => {
    return await page.evaluate((btnSel) => {
      // 1. Selector/Button arama
      const allBtns = Array.from(document.querySelectorAll(btnSel));
      const modelBtn = allBtns.find(b => {
        const txt = (b.innerText || b.textContent || '').toLowerCase();
        return txt.includes('flash') || txt.includes('pro') || txt.includes('next') || txt.includes('gemini');
      });
      return modelBtn ? (modelBtn.innerText || modelBtn.textContent || '').trim() : 'Bilinmiyor';
    }, selectors.ALL_BUTTONS);
  });

  const models = [
    { text: '⚡ Gemini Flash', callback_data: 'model_flash' },
    { text: '🧠 Gemini Pro', callback_data: 'model_pro' },
    { text: '🚀 Gemini Next', callback_data: 'model_next' }
  ];

  bot.sendMessage(chatId, `🧠 **Aktif Model:** \`${activeModel.error ? 'Bilinmiyor' : activeModel}\`\n\nYeni model seçin:`, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: models.map(m => [m])
    }
  });
}

async function changeModel(bot, query, config, targetModelKey) {
  const chatId = query.message.chat.id;
  const modelNameMap = {
    'flash': 'Flash',
    'pro': 'Pro',
    'next': 'Next'
  };

  const modelKeyword = modelNameMap[targetModelKey] || targetModelKey;

  const res = await withPage(config, async (page) => {
    // Dropdown / Selector tıkla
    await page.evaluate((btnSel) => {
      const allBtns = Array.from(document.querySelectorAll(btnSel));
      const modelBtn = allBtns.find(b => {
        const txt = (b.innerText || b.textContent || '').toLowerCase();
        return txt.includes('flash') || txt.includes('pro') || txt.includes('next') || txt.includes('gemini');
      });
      if (modelBtn) modelBtn.click();
    }, selectors.ALL_BUTTONS);

    await new Promise(r => setTimeout(r, 500));

    // Seçeneği tıkla
    return await page.evaluate((kw, btnSel) => {
      const allElems = Array.from(document.querySelectorAll(`${btnSel}, option, li, [role="option"]`));
      const option = allElems.find(el => {
        const txt = (el.innerText || el.textContent || '').toLowerCase();
        return txt.includes(kw.toLowerCase());
      });
      if (option) {
        option.click();
        return true;
      }
      return false;
    }, modelKeyword, selectors.ALL_BUTTONS);
  });

  if (!res.error) {
    bot.answerCallbackQuery(query.id, { text: `Model ${modelKeyword} olarak değiştirildi.` });
    bot.editMessageText(`✅ **Model Değiştirildi:** \`${modelKeyword}\``, {
      chat_id: chatId,
      message_id: query.message.message_id,
      parse_mode: 'Markdown'
    });
  } else {
    bot.answerCallbackQuery(query.id, { text: 'Masaüstü bağlantısı yok.' });
  }
}

module.exports = {
  showModelSelector,
  changeModel
};
