// src/features/approvals.js
// Handles approval discovery with stable DOM interaction identities while preserving the existing auto-approve selection policy.

const { discoverApprovals, activateApproval } = require('../engine/interactions');

async function checkAndHandleApprovals(page, bot, chatId, config) {
  try {
    const buttons = await discoverApprovals(page);
    if (!buttons.length) return false;

    if (config.autoApprove) {
      const preferred = buttons.find((item) => {
        const text = item.text.toLowerCase();
        return text.includes('project') || text.includes('allow') || text.includes('proceed') || text.includes('yes');
      }) || buttons[0];
      const result = await activateApproval(page, preferred.id);
      if (!result?.ok) return false;
      await bot.sendMessage(chatId, `\u26A1 Auto-approved: ${preferred.text}`);
      return true;
    }

    const inlineKeyboard = buttons.map((item) => [{
      text: `Approve: ${item.text}`,
      callback_data: `approval:${item.id}`
    }]);
    await bot.sendMessage(chatId, '\u26A0\uFE0F Antigravity is waiting for approval. Choose an action:', {
      reply_markup: { inline_keyboard: inlineKeyboard }
    });
    return true;
  } catch (error) {
    console.error('Approval check error:', error);
    return false;
  }
}

module.exports = { checkAndHandleApprovals };
