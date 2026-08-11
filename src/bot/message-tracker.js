// src/bot/message-tracker.js
// Maintains stable TeleGravity event keys to Telegram message IDs so streaming updates edit existing messages instead of creating spam.

class TelegramMessageTracker {
  constructor() { this.entries = new Map(); }

  get(key) { return this.entries.get(key) || null; }

  async upsert(bot, chatId, key, text, options = {}) {
    const current = this.entries.get(key);
    if (current && current.text === text) return current;
    if (current) {
      try {
        await bot.editMessageText(text, { chat_id: chatId, message_id: current.messageId, ...options });
        const updated = { messageId: current.messageId, text };
        this.entries.set(key, updated);
        return updated;
      } catch { /* Fall through and create a replacement message. */ }
    }
    const sent = await bot.sendMessage(chatId, text, options);
    const entry = { messageId: sent.message_id, text };
    this.entries.set(key, entry);
    return entry;
  }

  async remove(bot, chatId, key) {
    const current = this.entries.get(key);
    if (!current) return false;
    this.entries.delete(key);
    await bot.deleteMessage(chatId, current.messageId).catch(() => {});
    return true;
  }
}

module.exports = { TelegramMessageTracker };
