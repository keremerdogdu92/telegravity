// tests/response-lifecycle.test.js
// Verifies event-driven Telegram streaming and completion behavior with deterministic fake Antigravity state events.

import { describe, it, expect, vi } from 'vitest';
import { runPromptLifecycle, buildLiveText } from '../src/features/response-lifecycle.js';

function createObserver(states) {
  return {
    start: vi.fn(async (_config, onState) => {
      for (const state of states) queueMicrotask(() => onState(state));
    }),
    stop: vi.fn().mockResolvedValue(undefined)
  };
}

describe('Prompt response lifecycle', () => {
  it('formats visible thought progress separately from answer text', () => {
    const text = buildLiveText({
      activityText: 'Working..',
      latestAssistant: { text: '', thought: { header: 'Thinking..', text: 'Inspecting the project structure', live: true } }
    });
    expect(text).toContain('🧠 Thinking..');
    expect(text).toContain('Inspecting the project structure');
  });

  it('streams changed state and sends the verified final response', async () => {
    const initial = { status: 'idle', active: false, activityText: null, messages: [], latestAssistant: null };
    const thinking = { status: 'thinking', active: true, activityText: 'Working.', messages: [{ id: 'assistant:0', role: 'assistant', text: '', thought: null }], latestAssistant: { id: 'assistant:0', role: 'assistant', text: '', thought: null } };
    const complete = { status: 'idle', active: false, activityText: null, messages: [{ id: 'assistant:0', role: 'assistant', text: 'Final response', thought: null }], latestAssistant: { id: 'assistant:0', role: 'assistant', text: 'Final response', thought: null } };
    const observer = createObserver([initial, thinking, complete]);
    const page = {};
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 42 }),
      editMessageText: vi.fn().mockResolvedValue(true),
      deleteMessage: vi.fn().mockResolvedValue(true)
    };
    const sessionManager = { getPage: vi.fn().mockResolvedValue(page) };
    const sendAction = vi.fn().mockResolvedValue({ ok: true, action: 'send-message' });

    const result = await runPromptLifecycle(bot, { chatId: 123 }, { cdpHost: '127.0.0.1', cdpPort: '9333' }, 'Hello', {
      observer, sessionManager, sendAction, timeoutMs: 5000
    });

    expect(result.ok).toBe(true);
    expect(result.text).toBe('Final response');
    expect(sendAction).toHaveBeenCalledWith(page, 'Hello');
    expect(bot.editMessageText).toHaveBeenCalled();
    expect(bot.deleteMessage).toHaveBeenCalledWith(123, 42);
    expect(bot.sendMessage).toHaveBeenCalledWith(123, 'Final response', expect.any(Object));
  });
});
