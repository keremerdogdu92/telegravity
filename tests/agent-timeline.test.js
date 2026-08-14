// tests/agent-timeline.test.js
import { describe, it, expect } from 'vitest';
import { buildTimeline, formatTimeline } from '../src/features/agent-timeline.js';

describe('agent timeline', () => {
  it('shows a pending terminal action without falsely marking completion', () => {
    const state = {
      active: false,
      latestAssistant: { text: 'Old answer', thought: { header: 'Thought for 1s', live: false } },
      toolRequest: { title: 'Run command?', command: 'npm test' }, approvals: []
    };
    const events = buildTimeline(state);
    expect(events.map((event) => event.type)).toEqual(['thought', 'terminal']);
    expect(formatTimeline(state)).toContain('npm test');
    expect(events.some((event) => event.type === 'completed')).toBe(false);
  });

  it('shows worked summary and completion after the agent becomes idle', () => {
    const state = {
      active: false, approvals: [],
      latestAssistant: { text: 'All tests passed.', worked: 'Worked for 5s', thought: null }
    };
    expect(buildTimeline(state).map((event) => event.type)).toEqual(['worked', 'completed']);
    expect(formatTimeline(state)).toContain('All tests passed.');
  });
});