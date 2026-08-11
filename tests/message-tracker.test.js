// tests/message-tracker.test.js
// Verifies event-to-Telegram message identity tracking and edit-in-place behavior.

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
});
