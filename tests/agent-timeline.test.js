// tests/agent-timeline.test.js
// Verifies user-visible activity timeline construction from structured Antigravity state.

import { describe, it, expect } from 'vitest';
import { buildTimeline, formatTimeline } from '../src/features/agent-timeline.js';

describe('agent timeline', () => {
  it('orders visible thought, work summary, tool request and answer state', () => {
    const state = {
      active: false,
      latestAssistant: { text: 'Done', worked: 'Worked for 5s', thought: { header: 'Thought for 1s', live: false } },
      toolRequest: { title: 'Run command?', command: 'npm test' },
      approvals: []
    };
    const events = buildTimeline(state);
    expect(events.map((event) => event.type)).toEqual(['thought', 'worked', 'tool_request']);
    expect(formatTimeline(state)).toContain('npm test');
  });
});
