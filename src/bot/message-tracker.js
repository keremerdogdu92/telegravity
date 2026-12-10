// src/bot/message-tracker.js
// Maintains stable TeleGravity event keys to Telegram message IDs with 1.5s edit rate-limit coalescing and safe flush().

class TelegramMessageTracker {
  constructor(options = {}) {
    this.minEditIntervalMs = options.minEditIntervalMs !== undefined ? options.minEditIntervalMs : 1500;
    this.entries = new Map();
    this.timers = new Map();
    this.pending = new Map();
  }

  get(key) { return this.entries.get(key) || null; }

  _clearTimer(key) {
    const timer = this.timers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(key);
    }
  }

  async _commitEdit(bot, chatId, key, text, options = {}) {
    const current = this.entries.get(key);
    if (!current) {
      const sent = await bot.sendMessage(chatId, text, options);
      const entry = { messageId: sent.message_id, text, lastEditAt: Date.now(), cooldownUntil: 0 };
      this.entries.set(key, entry);
      return entry;
    }
    if (current.text === text) return current;
    try {
      await bot.editMessageText(text, { chat_id: chatId, message_id: current.messageId, ...options });
      const updated = { ...current, text, lastEditAt: Date.now(), cooldownUntil: 0 };
      this.entries.set(key, updated);
      return updated;
    } catch (error) {
      const msg = String(error?.message || error || '').toLowerCase();
      if (msg.includes('message is not modified')) {
        const updated = { ...current, text, lastEditAt: Date.now() };
        this.entries.set(key, updated);
        return updated;
      }
      const retryAfter = error?.response?.parameters?.retry_after;
      if (retryAfter) {
        const cooldownUntil = Date.now() + Number(retryAfter) * 1000;
        this.entries.set(key, { ...current, cooldownUntil });
        this._scheduleTrailing(bot, chatId, key, text, options, Number(retryAfter) * 1000);
        return current;
      }
      // Only spawn a replacement message if the original message was deleted/missing
      if (msg.includes('message to edit not found') || msg.includes('message_id_invalid')) {
        const sent = await bot.sendMessage(chatId, text, options);
        const entry = { messageId: sent.message_id, text, lastEditAt: Date.now(), cooldownUntil: 0 };
        this.entries.set(key, entry);
        return entry;
      }
      return current;
    }
  }

  _scheduleTrailing(bot, chatId, key, text, options, delayMs) {
    this.pending.set(key, { bot, chatId, text, options });
    if (this.timers.has(key)) return;
    const timer = setTimeout(async () => {
      this.timers.delete(key);
      const next = this.pending.get(key);
      this.pending.delete(key);
      if (!next) return;
      await this._commitEdit(next.bot, next.chatId, key, next.text, next.options).catch(() => {});
    }, Math.max(10, delayMs));
    if (typeof timer.unref === 'function') timer.unref();
    this.timers.set(key, timer);
  }

  async upsert(bot, chatId, key, text, options = {}) {
    const current = this.entries.get(key);
    if (!current) {
      return this._commitEdit(bot, chatId, key, text, options);
    }
    if (current.text === text && !this.pending.has(key)) return current;

    const now = Date.now();
    const earliest = Math.max((current.lastEditAt || 0) + this.minEditIntervalMs, current.cooldownUntil || 0);
    if (this.minEditIntervalMs > 0 && now < earliest) {
      this._scheduleTrailing(bot, chatId, key, text, options, earliest - now);
      return current;
    }
    this._clearTimer(key);
    this.pending.delete(key);
    return this._commitEdit(bot, chatId, key, text, options);
  }

  async flush(bot, chatId, key, finalText = null, options = {}) {
    this._clearTimer(key);
    const queued = this.pending.get(key);
    this.pending.delete(key);
    const textToWrite = finalText !== null ? finalText : queued?.text;
    const optsToUse = finalText !== null ? options : (queued?.options || options);
    if (textToWrite === undefined || textToWrite === null) return this.get(key);
    return this._commitEdit(bot, chatId, key, textToWrite, optsToUse);
  }

  async remove(bot, chatId, key) {
    this._clearTimer(key);
    this.pending.delete(key);
    const current = this.entries.get(key);
    if (!current) return false;
    this.entries.delete(key);
    await bot.deleteMessage(chatId, current.messageId).catch(() => {});
    return true;
  }
}

module.exports = { TelegramMessageTracker };
