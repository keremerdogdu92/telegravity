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
    const tracker = new TelegramMessageTracker({ minEditIntervalMs: 0 });
    await tracker.upsert(bot, 1, 'agent:activity', 'Working');
    await tracker.upsert(bot, 1, 'agent:activity', 'Thinking');
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.editMessageText).toHaveBeenCalledWith('Thinking', expect.objectContaining({ message_id: 42 }));
    expect(tracker.get('agent:activity').messageId).toBe(42);
  });

  it('does not spawn replacement spam on "message is not modified" errors', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 42 }),
      editMessageText: vi.fn().mockRejectedValue(new Error('ETELEGRAM: 400 Bad Request: message is not modified'))
    };
    const tracker = new TelegramMessageTracker({ minEditIntervalMs: 0 });
    await tracker.upsert(bot, 1, 'agent:activity', 'Working');
    await tracker.upsert(bot, 1, 'agent:activity', 'Thinking');
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(tracker.get('agent:activity').messageId).toBe(42);
  });

  it('throttles rapid edits and flushes the final frozen text cleanly', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 55 }),
      editMessageText: vi.fn().mockResolvedValue(true)
    };
    const tracker = new TelegramMessageTracker({ minEditIntervalMs: 1500 });
    await tracker.upsert(bot, 1, 'k', 'Step 1');
    await tracker.upsert(bot, 1, 'k', 'Step 2');
    await tracker.upsert(bot, 1, 'k', 'Step 3');
    // Rapid edits within 1500ms should be coalesced, not immediately sent
    expect(bot.editMessageText).toHaveBeenCalledTimes(0);
    await tracker.flush(bot, 1, 'k', '✅ Done');
    expect(bot.editMessageText).toHaveBeenCalledTimes(1);
    expect(bot.editMessageText).toHaveBeenCalledWith('✅ Done', expect.objectContaining({ message_id: 55 }));
  });
});
