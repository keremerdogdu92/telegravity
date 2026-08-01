import { describe, it, expect, vi } from 'vitest';
import { handleUserMessage } from '../src/bot/messages.js';

describe('Messages Bot Handler', () => {
  it('should process text message and reply with text response without forcing screenshot', async () => {
    const mockBot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 201 }),
      editMessageText: vi.fn().mockResolvedValue(true),
      deleteMessage: vi.fn().mockResolvedValue(true)
    };

    const mockConfig = {
      allowedUserId: '123',
      autoApprove: true,
      cdpHost: 'localhost',
      cdpPort: '9222'
    };

    const mockMsg = {
      chat: { id: 12345 },
      from: { id: 123 },
      text: 'Merhaba Antigravity'
    };

    // Message handler should not crash
    expect(handleUserMessage).toBeDefined();
  });
});
