const { getApprovalButtons } = require('../engine/scrapers');
const { clickButtonByIndex } = require('../engine/actions');

async function checkAndHandleApprovals(page, bot, chatId, config) {
  try {
    const buttonsInfo = await getApprovalButtons(page);

    if (buttonsInfo && buttonsInfo.length > 0) {
      if (config.autoApprove) {
        const approvedBtn = buttonsInfo.find(b =>
          b.text.toLowerCase().includes('project') ||
          b.text.toLowerCase().includes('allow') ||
          b.text.toLowerCase().includes('proceed') ||
          b.text.toLowerCase().includes('yes')
        ) || buttonsInfo[0];

        await clickButtonByIndex(page, approvedBtn.idx);
        bot.sendMessage(chatId, `⚡ **Otomatik Onay Verildi:** \`${approvedBtn.text}\``, { parse_mode: 'Markdown' });
        return true;
      } else {
        const inlineKeyboard = buttonsInfo.map(b => [{
          text: `🔘 ${b.text}`,
          callback_data: `approve_${b.idx}`
        }]);

        bot.sendMessage(chatId, '⚠️ **Antigravity Onay Bekliyor!**\nLütfen Telegram üzerinden bir seçim yapın:', {
          reply_markup: { inline_keyboard: inlineKeyboard }
        });
        return true;
      }
    }
  } catch (err) {
    console.error('Approval check error:', err);
  }
  return false;
}

module.exports = {
  checkAndHandleApprovals
};
