// tests/actions.test.js
// Covers verified message submission behavior and ensures failed Antigravity UI actions are reported instead of silently succeeding.

import { describe, it, expect, vi } from 'vitest';
import { typeAndSend } from '../src/engine/actions.js';

describe('Antigravity actions', () => {
  it('uses native CDP text insertion and clicks the verified send button', async () => {
    const cdp = { send: vi.fn().mockResolvedValue(true), detach: vi.fn().mockResolvedValue(true) };
    const keyboard = {
      down: vi.fn().mockResolvedValue(undefined),
      press: vi.fn().mockResolvedValue(undefined),
      up: vi.fn().mockResolvedValue(undefined)
    };
    const page = {
      keyboard,
      createCDPSession: vi.fn().mockResolvedValue(cdp),
      waitForSelector: vi.fn().mockResolvedValue(true),
      waitForFunction: vi.fn().mockResolvedValue(true),
      evaluate: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true)
    };

    const result = await typeAndSend(page, 'Hello Antigravity');

    expect(result).toEqual({ ok: true, action: 'send-message' });
    expect(cdp.send).toHaveBeenCalledWith('Input.insertText', { text: 'Hello Antigravity' });
    expect(cdp.detach).toHaveBeenCalledTimes(1);
  });

  it('returns an explicit failure when the composer cannot be focused', async () => {
    const page = {
      keyboard: {},
      waitForSelector: vi.fn().mockResolvedValue(true),
      evaluate: vi.fn().mockResolvedValue(false)
    };

    const result = await typeAndSend(page, 'Hello');
    expect(result.ok).toBe(false);
    expect(result.code).toBe('CHAT_INPUT_NOT_FOCUSED');
  });

  it('rejects empty messages without touching the page', async () => {
    const page = { waitForSelector: vi.fn() };
    const result = await typeAndSend(page, '   ');
    expect(result.code).toBe('INVALID_INPUT');
    expect(page.waitForSelector).not.toHaveBeenCalled();
  });
});
