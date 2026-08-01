const { getQuestionModal } = require('./scrapers');

async function checkDOMChanges(page, bot, chatId) {
  if (!page) return false;

  const modal = await getQuestionModal(page);
  if (modal && modal.found) {
    const inlineKeyboard = modal.options.map((opt) => [{
      text: `${modal.isMultiSelect ? '☐ ' : ''}${opt.text}`,
      callback_data: modal.isMultiSelect ? `q_multi_${opt.index}` : `q_single_${opt.index}`
    }]);

    if (modal.isMultiSelect) {
      inlineKeyboard.push([
        { text: '✅ Gönder', callback_data: 'q_submit' },
        { text: '⏭️ Atla', callback_data: 'q_skip' }
      ]);
    }

    await bot.sendMessage(chatId, `❓ *Antigravity Soru Soruyor:*\n\n${modal.question}`, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: inlineKeyboard
      }
    });

    return true;
  }

  return false;
}

module.exports = {
  checkDOMChanges
};
