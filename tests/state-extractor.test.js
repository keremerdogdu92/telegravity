// tests/state-extractor.test.js
// Validates the normalized agent-state contract used by streaming, activity tracking, and Telegram message synchronization.

import { describe, it, expect } from 'vitest';
import { normalizeExtractedState, extractAgentState } from '../src/engine/state-extractor.js';

describe('Structured agent state', () => {
  it('marks a live visible thought as thinking', () => {
    const state = normalizeExtractedState({
      active: true,
      activityText: 'Working..',
      messages: [
        { id: 'user:0', role: 'user', text: 'Explain this' },
        { id: 'assistant:0', role: 'assistant', text: '', thought: { header: 'Thinking..', text: 'Visible progress', live: true } }
      ]
    });

    expect(state.status).toBe('thinking');
    expect(state.activityText).toBe('Working..');
    expect(state.latestAssistant.id).toBe('assistant:0');
  });

  it('marks a completed assistant message as idle', () => {
    const state = normalizeExtractedState({
      active: false,
      messages: [
        { id: 'assistant:0', role: 'assistant', text: 'Final answer', thought: { header: 'Thought for 3s', text: 'Visible reasoning summary', live: false } }
      ]
    });

    expect(state.status).toBe('idle');
    expect(state.latestAssistant.text).toBe('Final answer');
  });


  it('prioritizes a pending interactive question over idle response state', () => {
    const state = normalizeExtractedState({
      active: false,
      messages: [{ id: 'assistant:0', role: 'assistant', text: 'Waiting for user input' }],
      question: { id: 'q1', title: 'Choose one', options: [{ index: 0, text: 'A' }], multi: false }
    });
    expect(state.status).toBe('waiting_question');
    expect(state.question.title).toBe('Choose one');
  });

  it('returns ready when no conversation exists', () => {
    const state = normalizeExtractedState({ active: false, messages: [] });
    expect(state.status).toBe('ready');
    expect(state.latestAssistant).toBeNull();
  });

  it('supports modern Antigravity data-testid message and activity selectors', async () => {
    let evaluatedSource = '';
    const page = {
      evaluate: async (fn) => {
        evaluatedSource = String(fn);
        return { conversationId: 'conv-1', active: true, activityText: 'Running tests', messages: [], approvals: [], question: null, toolRequest: null };
      }
    };
    await extractAgentState(page);
    expect(evaluatedSource).toContain('[data-testid="user-message"]');
    expect(evaluatedSource).toContain('[data-testid="agent-response"]');
    expect(evaluatedSource).toContain('input-cancel-button');
    expect(evaluatedSource).toContain('status-loading-spinner');
    expect(evaluatedSource).toContain('hasResponseToolbar');
    expect(evaluatedSource).toContain('step-plan-item');
  });

  it('normalizes semantic signals and progress fields cleanly', () => {
    const state = normalizeExtractedState({
      active: false,
      messages: [{ id: 'a:0', role: 'assistant', text: 'Done', worked: 'Worked for 8s' }],
      signals: { hasCancelButton: false, hasWorkedFor: true, hasResponseToolbar: true, hasSendReady: true },
      progress: { planSteps: [{ text: 'Step 1', status: 'done' }], toolCalls: [{ label: 'Run tests', status: 'done' }] }
    });
    expect(state.signals.hasWorkedFor).toBe(true);
    expect(state.signals.hasResponseToolbar).toBe(true);
    expect(state.progress.planSteps).toHaveLength(1);
    expect(state.progress.toolCalls).toHaveLength(1);
  });
});
