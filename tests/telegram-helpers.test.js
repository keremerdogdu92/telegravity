import { describe, it, expect, vi } from 'vitest';
import { sendLongText, splitMessage } from '../src/utils/telegram-helpers.js';

describe('Telegram Helpers - sendLongText & splitMessage', () => {
  it('sends one Markdown message when text is below 3800 chars', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 101 }) };
    await sendLongText(bot, 12345, 'Kısa mesaj');
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);
    expect(bot.sendMessage).toHaveBeenCalledWith(12345, 'Kısa mesaj', expect.objectContaining({ parse_mode: 'Markdown' }));
  });

  it('automatically sends all chunks sequentially for long text without cutting off', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 102 }) };
    const text = `${'A'.repeat(3000)}\n\n${'B'.repeat(2000)}`;
    await sendLongText(bot, 12345, text, { chunkDelayMs: 0, message_thread_id: 7 });
    expect(bot.sendMessage).toHaveBeenCalledTimes(2);
    expect(bot.sendMessage.mock.calls[0][1]).toContain('A'.repeat(100));
    expect(bot.sendMessage.mock.calls[1][1]).toContain('B'.repeat(100));
    expect(bot.sendMessage.mock.calls[0][2].message_thread_id).toBe(7);
    expect(bot.sendMessage.mock.calls[1][2].message_thread_id).toBe(7);
  });

  it('closes and reopens fenced code blocks cleanly across split chunks', () => {
    const codeLines = Array.from({ length: 40 }, (_, i) => `const line${i} = "${'x'.repeat(100)}";`).join('\n');
    const text = `Örnek:\n\`\`\`js\n${codeLines}\n\`\`\`\nBitti.`;
    const chunks = splitMessage(text, 1200);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].trimEnd().endsWith('```')).toBe(true);
    expect(chunks[1].startsWith('```js\n')).toBe(true);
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
