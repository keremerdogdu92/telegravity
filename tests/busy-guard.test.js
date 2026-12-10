import { describe, it, expect, vi } from 'vitest';
import { checkBusyAndPrompt, handleBusyCallback, drainQueuedPrompt } from '../src/features/busy-guard.js';

describe('Busy-conversation guard', () => {
  it('passes through immediately when the active conversation is idle', async () => {
    const bot = { sendMessage: vi.fn(), sendPhoto: vi.fn() };
    const result = await checkBusyAndPrompt(bot, { chatId: 1, messageThreadId: 5 }, {}, 'Merhaba', {}, {
      extractAgentState: async () => ({ active: false, status: 'idle', conversationId: 'conv-1' })
    });
    expect(result.busy).toBe(false);
    expect(bot.sendMessage).not.toHaveBeenCalled();
  });

  it('sends an automatic screenshot and 3-button confirmation when this conversation is busy', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 77 }),
      answerCallbackQuery: vi.fn().mockResolvedValue(true),
      editMessageText: vi.fn().mockResolvedValue(true)
    };
    const sendScreenshot = vi.fn().mockResolvedValue(undefined);
    const result = await checkBusyAndPrompt(bot, { chatId: 1, messageThreadId: 5 }, {}, 'Yeni görev', {}, {
      extractAgentState: async () => ({ active: true, status: 'thinking', activityText: 'Running tests', conversationId: 'conv-1' }),
      sendScreenshot
    });

    expect(result.busy).toBe(true);
    expect(sendScreenshot).toHaveBeenCalledTimes(1);
    const [, text, opts] = bot.sendMessage.mock.calls[0];
    expect(text).toContain('çalışıyor');
    const buttons = opts.reply_markup.inline_keyboard.flat();
    expect(buttons.map((b) => b.callback_data)).toEqual([
      `busy:send:${result.busyId}`,
      `busy:queue:${result.busyId}`,
      `busy:cancel:${result.busyId}`
    ]);

    // Test queueing via callback
    await handleBusyCallback(bot, {
      id: 'cb1',
      data: `busy:queue:${result.busyId}`,
      message: { chat: { id: 1 }, message_id: 77, message_thread_id: 5 }
    }, {});
    const queued = drainQueuedPrompt('conv-1');
    expect(queued?.text).toBe('Yeni görev');
  });
});
