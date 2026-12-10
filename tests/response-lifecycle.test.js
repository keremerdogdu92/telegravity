// tests/response-lifecycle.test.js
// Verifies event-driven semantic completion, frozen progress summary above final reply, and full delivery.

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

  it('freezes the progress summary above the final reply instead of deleting it', async () => {
    const initial = { status: 'idle', active: false, activityText: null, messages: [], latestAssistant: null, signals: {}, progress: { planSteps: [], toolCalls: [] } };
    const thinking = {
      status: 'thinking', active: true, activityText: 'Running tests',
      messages: [{ id: 'assistant:0', role: 'assistant', text: '', thought: null }],
      latestAssistant: { id: 'assistant:0', role: 'assistant', text: '', thought: null },
      signals: { hasCancelButton: true, hasRunningTool: true },
      progress: { planSteps: [{ text: 'Run checks', status: 'active' }], toolCalls: [{ label: 'Running tests', status: 'running' }] }
    };
    const complete = {
      status: 'idle', active: false, activityText: null,
      messages: [{ id: 'assistant:0', role: 'assistant', text: 'Final response', thought: null, worked: 'Worked for 4s' }],
      latestAssistant: { id: 'assistant:0', role: 'assistant', text: 'Final response', thought: null, worked: 'Worked for 4s' },
      signals: { hasCancelButton: false, hasSendReady: true, hasWorkedFor: true, hasResponseToolbar: true },
      progress: { planSteps: [{ text: 'Run checks', status: 'done' }], toolCalls: [{ label: 'Running tests', status: 'done' }], worked: 'Worked for 4s' }
    };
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
      observer, sessionManager, sendAction,
      skipBusyCheck: true,
      skipFollowUpWatch: true,
      detectorOptions: { highConfidenceMs: 10, mediumConfidenceMs: 20, multiToolCorridorMs: 30 },
      extractAgentState: async () => complete,
      timeoutMs: 5000
    });

    expect(result.ok).toBe(true);
    expect(result.text).toBe('Final response');
    expect(sendAction).toHaveBeenCalledWith(page, 'Hello');
    // Progress message stays on top (edited to frozen summary, NOT deleted!)
    expect(bot.deleteMessage).not.toHaveBeenCalled();
    expect(bot.editMessageText).toHaveBeenCalledWith(expect.stringContaining('✅ Süreç Özeti'), expect.objectContaining({ message_id: 42 }));
    expect(bot.sendMessage).toHaveBeenCalledWith(123, 'Final response', expect.any(Object));
  });
});
