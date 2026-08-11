// src/features/interaction-messages.js
// Publishes deduplicated Telegram interaction cards and preserves the existing auto-approve policy using stable DOM identities.

const { setInteraction } = require('../engine/interaction-registry');
const { activateApproval } = require('../engine/interactions');

class InteractionMessageTracker {
  constructor() { this.sent = new Set(); }

  async publish(bot, context, state, runtime = {}) {
    const { chatId, messageThreadId } = context;
    const approvals = state.approvals || [];
    if (approvals.length) {
      if (runtime.config?.autoApprove) {
        const preferred = approvals.find((item) => {
          const text = item.text.toLowerCase();
          return text.includes('project') || text.includes('allow') || text.includes('proceed') || text.includes('yes');
        }) || approvals[0];
        const key = `auto:${preferred.id}`;
        if (!this.sent.has(key)) {
          this.sent.add(key);
          const page = await runtime.sessionManager.getPage(runtime.config);
          const result = await activateApproval(page, preferred.id);
          if (result?.ok) await bot.sendMessage(chatId, `\u26A1 Auto-approved: ${preferred.text}`, { message_thread_id: messageThreadId });
        }
      } else {
        for (const approval of approvals) {
          const key = `approval:${approval.id}`;
          if (this.sent.has(key)) continue;
          this.sent.add(key);
          await bot.sendMessage(chatId, `\u26A0\uFE0F Antigravity is waiting for approval\n\n${approval.text}`, {
            message_thread_id: messageThreadId,
            reply_markup: { inline_keyboard: [[{ text: `Approve: ${approval.text}`, callback_data: `approval:${approval.id}` }]] }
          });
        }
      }
    }

    const toolRequest = state.toolRequest;
    if (toolRequest && !this.sent.has(`tool:${toolRequest.id}`)) {
      this.sent.add(`tool:${toolRequest.id}`);
      setInteraction(toolRequest.id, { type: 'tool', ...toolRequest });
      const buttons = [];
      if (toolRequest.canRun) buttons.push({ text: 'Run', callback_data: `tool:${toolRequest.id}:run` });
      if (toolRequest.canSkip) buttons.push({ text: 'Skip', callback_data: `tool:${toolRequest.id}:skip` });
      await bot.sendMessage(chatId, `\uD83D\uDEE0\uFE0F ${toolRequest.title}\n\n${toolRequest.command}`, {
        message_thread_id: messageThreadId,
        reply_markup: { inline_keyboard: [buttons] }
      });
    }

    const question = state.question;
    if (!question || this.sent.has(`question:${question.id}`)) return;
    this.sent.add(`question:${question.id}`);
    setInteraction(question.id, question);
    const rows = question.options.map((option) => [{
      text: `${question.multi ? (option.selected ? '[x]' : '[ ]') : '( )'} ${option.text}`,
      callback_data: `question:${question.id}:${question.multi ? 'multi' : 'single'}:${option.index}`
    }]);
    if (question.multi) rows.push([{ text: 'Submit', callback_data: `question:${question.id}:submit` }, { text: 'Skip', callback_data: `question:${question.id}:skip` }]);
    await bot.sendMessage(chatId, `\u2753 ${question.title}`, { message_thread_id: messageThreadId, reply_markup: { inline_keyboard: rows } });
  }
}

module.exports = { InteractionMessageTracker };
