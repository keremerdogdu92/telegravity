import { describe, it, expect, vi } from 'vitest';
import { takeScreenshot } from '../src/features/screenshots.js';

describe('Screenshots feature', () => {
  it('does not crash when withPage callback resolves to undefined', async () => {
    const bot = { sendMessage: vi.fn(), sendPhoto: vi.fn().mockResolvedValue(true) };
    const page = { screenshot: vi.fn().mockResolvedValue(Buffer.from('png')) };
    await expect(
      takeScreenshot(bot, 123, {}, 'Test caption', {
        withPage: async (_cfg, fn) => fn(page),
        sendScreenshot: async () => undefined
      })
    ).resolves.not.toThrow();
    expect(bot.sendMessage).not.toHaveBeenCalled();
  });
});
