// tests/text-reader.test.js
// Verifies the compatibility response reader against the structured Antigravity state contract.

import { describe, it, expect } from 'vitest';
import { readLastAgentResponse } from '../src/engine/text-reader.js';

describe('Text Reader Module', () => {
  it('returns the latest completed assistant response from structured state', async () => {
    const mockPage = {
      evaluate: async () => ({
        active: false,
        activityText: null,
        messages: [
          { id: 'user:0', role: 'user', text: 'Merhaba' },
          { id: 'assistant:0', role: 'assistant', text: 'Antigravity yanıtı metni.', rawText: 'Thought for 2s\nAntigravity yanıtı metni.', thought: { header: 'Thought for 2s', text: null, live: false } }
        ]
      })
    };

    const result = await readLastAgentResponse(mockPage);
    expect(result.text).toBe('Antigravity yanıtı metni.');
    expect(result.isComplete).toBe(true);
    expect(result.thought.header).toBe('Thought for 2s');
  });

  it('marks a live response as incomplete', async () => {
    const mockPage = {
      evaluate: async () => ({
        active: true,
        activityText: 'Working..',
        messages: [
          { id: 'assistant:0', role: 'assistant', text: '', rawText: 'Thinking..', thought: { header: 'Thinking..', text: 'Visible progress', live: true } }
        ]
      })
    };

    const result = await readLastAgentResponse(mockPage);
    expect(result.isComplete).toBe(false);
    expect(result.status).toBe('thinking');
  });

  it('returns empty text and incomplete state when no response exists', async () => {
    const mockPage = { evaluate: async () => ({ active: false, messages: [] }) };
    const result = await readLastAgentResponse(mockPage);
    expect(result.text).toBe('');
    expect(result.isComplete).toBe(false);
  });
});
