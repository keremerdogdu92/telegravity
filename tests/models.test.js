import { describe, it, expect, vi } from 'vitest';
import { showModelSelector, changeModel } from '../src/features/models.js';

describe('Dynamic model selector', () => {
  it('renders live Antigravity model options dynamically as Telegram buttons', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) };
    const result = await showModelSelector(bot, 123, {}, {
      withPage: async () => ({
        activeModel: 'Gemini 4 Neon Medium',
        options: ['Gemini 4 Neon Medium', 'Gemini 4 Carbon Medium', 'Claude Sonnet 5.5 Medium']
      })
    });
    expect(result.options).toHaveLength(3);
    const [, text, opts] = bot.sendMessage.mock.calls[0];
    expect(text).toContain('Gemini 4 Neon Medium');
    const buttons = opts.reply_markup.inline_keyboard.flat();
    expect(buttons[0].text).toContain('✅');
    expect(buttons[0].callback_data).toBe('model_idx_0');
    expect(buttons[2].text).toContain('Claude Sonnet 5.5 Medium');
    expect(buttons[2].callback_data).toBe('model_idx_2');
  });

  it('selects a dynamic model by index without crashing on empty response', async () => {
    const bot = {
      answerCallbackQuery: vi.fn().mockResolvedValue(true),
      editMessageText: vi.fn().mockResolvedValue(true)
    };
    const query = { id: 'q1', message: { chat: { id: 123 }, message_id: 42 } };
    await changeModel(bot, query, {}, 'idx_1', {
      withPage: async () => ({ ok: true, selected: 'Gemini 4 Carbon Medium' })
    });
    expect(bot.editMessageText).toHaveBeenCalledWith(
      expect.stringContaining('Gemini 4 Carbon Medium'),
      expect.objectContaining({ chat_id: 123, message_id: 42 })
    );
  });
});
