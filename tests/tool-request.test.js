// tests/tool-request.test.js
// Verifies terminal tool requests remain pending until the user explicitly chooses Run or Skip.

import { describe, it, expect, vi } from 'vitest';
import { normalizeExtractedState } from '../src/engine/state-extractor.js';
import { InteractionMessageTracker } from '../src/features/interaction-messages.js';

describe('terminal tool request state', () => {
  it('uses waiting_tool status instead of treating the interaction card as a final answer', () => {
    const state = normalizeExtractedState({
      active: false,
      messages: [{ id: 'assistant:1', role: 'assistant', text: 'Waiting for user input', thought: null }],
      toolRequest: { id: 'tool1', title: 'Run echo TEST?', command: 'echo TEST', canRun: true, canSkip: true }
    });
    expect(state.status).toBe('waiting_tool');
  });

  it('publishes explicit Run and Skip buttons without auto-running the command', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) };
    const tracker = new InteractionMessageTracker();
    await tracker.publish(bot, { chatId: 1 }, {
      approvals: [],
      question: null,
      toolRequest: { id: 'tool1', title: 'Run echo TEST?', command: 'echo TEST', canRun: true, canSkip: true }
    }, { config: { autoApprove: true } });
    const options = bot.sendMessage.mock.calls[0][2];
    expect(options.reply_markup.inline_keyboard[0][0].callback_data).toBe('tool:tool1:run');
    expect(options.reply_markup.inline_keyboard[0][1].callback_data).toBe('tool:tool1:skip');
  });
});
