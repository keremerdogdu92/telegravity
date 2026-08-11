// tests/dashboard.test.js
// Verifies human-readable agent and attention dashboards without inventing background agent state.

import { describe, it, expect } from 'vitest';
import { formatAgents, formatInbox } from '../src/features/dashboard.js';

describe('dashboard formatting', () => {
  it('marks only the selected conversation with live state', () => {
    const text = formatAgents({ conversations: [
      { title: 'Active', selected: true },
      { title: 'Background', selected: false }
    ] }, { status: 'thinking' });
    expect(text).toContain('Active ? thinking');
    expect(text).toContain('Background ? background/not mounted');
  });

  it('collects question, tool and approval attention items', () => {
    const text = formatInbox({
      question: { title: 'Choose an option' },
      toolRequest: { title: 'Run command?', command: 'npm test' },
      approvals: [{ text: 'Allow once' }]
    });
    expect(text).toContain('Choose an option');
    expect(text).toContain('npm test');
    expect(text).toContain('Allow once');
  });
});
