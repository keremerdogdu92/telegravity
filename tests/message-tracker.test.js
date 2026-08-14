// tests/message-tracker.test.js
import { describe, it, expect, vi } from 'vitest';
import { TelegramMessageTracker } from '../src/bot/message-tracker.js';

describe('TelegramMessageTracker', () => {
  it('creates once and edits the same Telegram message for subsequent state changes', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 42 }),
      editMessageText: vi.fn().mockResolvedValue(true),
      deleteMessage: vi.fn().mockResolvedValue(true)
    };
    const tracker = new TelegramMessageTracker();
    await tracker.upsert(bot, 1, 'agent:activity', 'Working');
    await tracker.upsert(bot, 1, 'agent:activity', 'Thinking');
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.editMessageText).toHaveBeenCalledWith('Thinking', expect.objectContaining({ message_id: 42 }));
    expect(tracker.get('agent:activity').messageId).toBe(42);
  });

  it('creates a replacement message when Telegram edit fails', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValueOnce({ message_id: 42 }).mockResolvedValueOnce({ message_id: 43 }),
      editMessageText: vi.fn().mockRejectedValue(new Error('message is not modified'))
    };
    const tracker = new TelegramMessageTracker();
    await tracker.upsert(bot, 1, 'agent:activity', 'Working');
    await tracker.upsert(bot, 1, 'agent:activity', 'Thinking');
    expect(bot.sendMessage).toHaveBeenCalledTimes(2);
    expect(tracker.get('agent:activity').messageId).toBe(43);
  });
});