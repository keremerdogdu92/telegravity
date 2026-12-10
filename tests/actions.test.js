// tests/actions.test.js
// Covers verified Antigravity message submission, native input fallback, and explicit failures.

import { describe, it, expect, vi } from 'vitest';
import { typeAndSend } from '../src/engine/actions.js';

describe('Antigravity actions', () => {
  it('uses native CDP insertion plus Enter and verifies that a user message was added', async () => {
    const cdp = { send: vi.fn().mockResolvedValue(true), detach: vi.fn().mockResolvedValue(true) };
    const page = {
      bringToFront: vi.fn().mockResolvedValue(undefined),
      keyboard: { down: vi.fn(), press: vi.fn(), up: vi.fn() },
      createCDPSession: vi.fn().mockResolvedValue(cdp),
      waitForSelector: vi.fn().mockResolvedValue(true),
      $$eval: vi.fn().mockResolvedValue(2),
      waitForFunction: vi.fn().mockResolvedValue(true),
      evaluate: vi.fn().mockResolvedValueOnce({ focused: true, hasContent: false })
    };

    const result = await typeAndSend(page, 'Hello Antigravity');
    expect(result).toEqual({ ok: true, action: 'send-message', verified: true });
    expect(cdp.send).toHaveBeenCalledWith('Input.insertText', { text: 'Hello Antigravity' });
    expect(page.$$eval).toHaveBeenCalledWith(expect.stringContaining('[data-testid="user-message"]'), expect.any(Function));
    expect(page.waitForFunction).toHaveBeenCalled();
  });

  it('returns an explicit failure when the composer cannot be focused', async () => {
    const page = {
      bringToFront: vi.fn().mockResolvedValue(undefined),
      keyboard: {},
      waitForSelector: vi.fn().mockResolvedValue(true),
      $$eval: vi.fn().mockResolvedValue(0),
      evaluate: vi.fn().mockResolvedValue({ focused: false, hasContent: false })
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
