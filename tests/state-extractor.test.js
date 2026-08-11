// tests/state-extractor.test.js
// Validates the normalized agent-state contract used by streaming, activity tracking, and Telegram message synchronization.

import { describe, it, expect } from 'vitest';
import { normalizeExtractedState } from '../src/engine/state-extractor.js';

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

  it('returns ready when no conversation exists', () => {
    const state = normalizeExtractedState({ active: false, messages: [] });
    expect(state.status).toBe('ready');
    expect(state.latestAssistant).toBeNull();
  });
});
