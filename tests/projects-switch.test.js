import { describe, it, expect, vi } from 'vitest';
import { handleProjectCallback, registerNavigation } from '../src/features/projects.js';

describe('Conversation switch confirmation & last message preview', () => {
  it('sends a clear switch message with the last assistant message in the same topic', async () => {
    registerNavigation({
      projects: [],
      conversations: [{ id: 'conv-123', title: 'Telegravity Test', scope: 'standalone', selected: false }]
    });

    const bot = {
      answerCallbackQuery: vi.fn().mockResolvedValue(true),
      editMessageText: vi.fn().mockResolvedValue(true),
      sendMessage: vi.fn().mockResolvedValue({ message_id: 99 })
    };
    const query = {
      id: 'q-switch',
      data: 'nav:conversation:conv-123',
      message: { chat: { id: -1005691264690 }, message_id: 50, message_thread_id: 7 }
    };

    await handleProjectCallback(bot, query, {}, {
      withPage: async (_cfg, fn) => fn({}),
      openConversation: async () => ({ ok: true, id: 'conv-123' }),
      wait: async () => {},
      extractAgentState: async () => ({
        status: 'idle',
        active: false,
        messages: [
          { role: 'user', text: 'Son durum nedir?' },
          { role: 'assistant', text: 'Tüm testler geçti ve sistem hazır.' }
        ],
        latestAssistant: { role: 'assistant', text: 'Tüm testler geçti ve sistem hazır.' }
      })
    });

    expect(bot.sendMessage).toHaveBeenCalled();
    const [chatId, text, opts] = bot.sendMessage.mock.calls[0];
    expect(chatId).toBe(-1005691264690);
    expect(opts.message_thread_id).toBe(7);
    expect(text).toContain('Telegravity Test');
    expect(text).toContain('Tüm testler geçti ve sistem hazır.');
  });
});
