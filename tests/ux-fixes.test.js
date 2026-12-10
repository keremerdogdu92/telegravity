import { describe, it, expect, vi } from 'vitest';
import { extractAgentState } from '../src/engine/state-extractor.js';
import { isAllowedChat } from '../src/bot/middleware.js';
import { showModelSelector } from '../src/features/models.js';
import { takeScreenshot } from '../src/features/screenshots.js';

describe('Multi-PC Forum UX fixes', () => {
  it('strips style and script elements from extracted agent responses', async () => {
    let source = '';
    const page = {
      evaluate: async (fn) => {
        source = String(fn);
        return { conversationId: 'c1', active: false, activityText: null, messages: [], approvals: [], question: null, toolRequest: null };
      }
    };
    await extractAgentState(page);
    expect(source).toContain("'style'");
    expect(source).toContain("'script'");
  });

  it('isolates bots to their configured forum group while allowing private DMs', () => {
    const config = { telegramForumChatId: '-1005955333918' };
    expect(isAllowedChat({ id: 1092134882, type: 'private' }, config)).toBe(true);
    expect(isAllowedChat({ id: -1005955333918, type: 'supergroup' }, config)).toBe(true);
    expect(isAllowedChat({ id: -1006075714458, type: 'supergroup' }, config)).toBe(false);
  });

  it('forwards message_thread_id in /model and /screen replies', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) };
    await showModelSelector(bot, -1005955333918, {}, {
      messageThreadId: 42,
      withPage: async () => ({ activeModel: 'Gemini 4 Neon Medium', options: ['Gemini 4 Neon Medium'] })
    });
    expect(bot.sendMessage.mock.calls[0][2]).toMatchObject({ message_thread_id: 42 });

    const sendScreenshot = vi.fn().mockResolvedValue(undefined);
    await takeScreenshot(bot, -1005955333918, {}, 'Shot', {
      messageThreadId: 42,
      withPage: async (_cfg, fn) => fn({}),
      sendScreenshot
    });
    expect(sendScreenshot).toHaveBeenCalledWith(bot, -1005955333918, {}, 'Shot', { message_thread_id: 42 });
  });
});
