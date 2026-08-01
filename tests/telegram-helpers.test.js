import { describe, it, expect, vi } from 'vitest';
import { sendLongText } from '../src/utils/telegram-helpers.js';

describe('Telegram Helpers - sendLongText', () => {
  it('should send single message if text is shorter than limit', async () => {
    const mockBot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 101 })
    };

    const result = await sendLongText(mockBot, 12345, 'Kısa mesaj');

    expect(mockBot.sendMessage).toHaveBeenCalledTimes(1);
    expect(mockBot.sendMessage).toHaveBeenCalledWith(12345, 'Kısa mesaj', expect.any(Object));
  });

  it('should split long text and append inline button for remaining part', async () => {
    const mockBot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 102 })
    };

    const longText = 'A'.repeat(5000);
    const result = await sendLongText(mockBot, 12345, longText);

    expect(mockBot.sendMessage).toHaveBeenCalledTimes(1);
    const lastCallArg = mockBot.sendMessage.mock.calls[0][2];
    expect(lastCallArg.reply_markup).toBeDefined();
    expect(lastCallArg.reply_markup.inline_keyboard[0][0].text).toContain('Kalanını Gör');
  });
});
