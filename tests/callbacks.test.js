import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerCallbacks } from '../src/bot/callbacks.js';

describe('Callbacks Handler', () => {
  let mockBot;
  let callbackHandler;
  const mockConfig = { allowedUserId: '123', cdpHost: 'localhost', cdpPort: '9222' };

  beforeEach(() => {
    mockBot = {
      on: vi.fn((event, handler) => {
        if (event === 'callback_query') callbackHandler = handler;
      }),
      answerCallbackQuery: vi.fn().mockResolvedValue(true),
      editMessageText: vi.fn().mockResolvedValue(true),
      sendMessage: vi.fn().mockResolvedValue(true)
    };

    registerCallbacks(mockBot, mockConfig);
  });

  it('should reject unauthorized callback queries', async () => {
    const query = {
      id: 'q1',
      from: { id: 999 },
      message: { chat: { id: 555 }, message_id: 100 },
      data: 'approve_0'
    };

    await callbackHandler(query);

    expect(mockBot.answerCallbackQuery).toHaveBeenCalledWith('q1', { text: 'Yetkisiz işlem.' });
  });

  it('should handle q_single_ callback for question modal single select', async () => {
    const query = {
      id: 'q2',
      from: { id: 123 },
      message: { chat: { id: 555 }, message_id: 100 },
      data: 'q_single_2'
    };

    // Should not throw - handler should exist and process q_single_
    await callbackHandler(query);

    // Should acknowledge the callback (not just silently ignore)
    expect(mockBot.answerCallbackQuery).toHaveBeenCalled();
  });

  it('should handle q_submit callback for question modal submit', async () => {
    const query = {
      id: 'q3',
      from: { id: 123 },
      message: { chat: { id: 555 }, message_id: 100 },
      data: 'q_submit'
    };

    await callbackHandler(query);

    expect(mockBot.answerCallbackQuery).toHaveBeenCalled();
  });

  it('should handle q_skip callback for question modal skip', async () => {
    const query = {
      id: 'q4',
      from: { id: 123 },
      message: { chat: { id: 555 }, message_id: 100 },
      data: 'q_skip'
    };

    await callbackHandler(query);

    expect(mockBot.answerCallbackQuery).toHaveBeenCalled();
  });
});
