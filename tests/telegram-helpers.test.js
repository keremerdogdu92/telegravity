import { describe, it, expect, vi } from 'vitest';
import { sendLongText } from '../src/utils/telegram-helpers.js';

describe('Telegram Helpers - sendLongText', () => {
  it('sends one Markdown message when text is below the limit', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 101 }) };
    await sendLongText(bot, 12345, 'Kısa mesaj');
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.sendMessage).toHaveBeenCalledWith(12345, 'Kısa mesaj', expect.objectContaining({ parse_mode: 'Markdown' }));
  });

  it('adds a continuation button for long text', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 102 }) };
    await sendLongText(bot, 12345, 'A'.repeat(5000));
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.sendMessage.mock.calls[0][2].reply_markup.inline_keyboard[0][0].text).toContain('Kalanını Gör');
  });

  it('retries as plain text when Telegram rejects malformed Markdown', async () => {
    const bot = { sendMessage: vi.fn()
      .mockRejectedValueOnce(new Error("Bad Request: can't parse entities"))
      .mockResolvedValueOnce({ message_id: 103 }) };
    await sendLongText(bot, 12345, 'broken _ markdown');
    expect(bot.sendMessage).toHaveBeenCalledTimes(2);
    expect(bot.sendMessage.mock.calls[0][2].parse_mode).toBe('Markdown');
    expect(bot.sendMessage.mock.calls[1][2].parse_mode).toBeUndefined();
  });
});