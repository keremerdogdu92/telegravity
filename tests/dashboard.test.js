// tests/dashboard.test.js
// Verifies interactive agent and attention dashboard rendering without inventing background state.

import { describe, it, expect } from 'vitest';
import { buildAgentsView, buildInboxView } from '../src/features/dashboard.js';

describe('dashboard views', () => {
  it('marks only the selected conversation with live state and exposes stable navigation callbacks', () => {
    const view = buildAgentsView({ conversations: [
      { id: 'conv-a', title: 'Active', selected: true },
      { id: 'conv-b', title: 'Background', selected: false }
    ] }, { status: 'thinking', active: true, activityText: 'Working', approvals: [] });
    expect(view.text).toContain('Active - thinking');
    expect(view.text).toContain('Background - background/not mounted');
    expect(view.keyboard[0][0].callback_data).toBe('nav:conversation:conv-a');
    expect(view.keyboard[1][0].callback_data).toBe('nav:conversation:conv-b');
  });

  it('collects actionable question, tool and approval items', () => {
    const view = buildInboxView({
      question: { id: 'q1', title: 'Choose an option', multi: false, options: [{ index: 0, text: 'A' }] },
      toolRequest: { id: 't1', title: 'Run command?', command: 'npm test', canRun: true, canSkip: true },
      approvals: [{ id: 'a1', text: 'Allow project' }]
    });
    expect(view.text).toContain('Choose an option');
    expect(view.text).toContain('npm test');
    expect(view.text).toContain('Allow project');
    expect(view.keyboard.flat().map((item) => item.callback_data)).toEqual(expect.arrayContaining(['question:q1:single:0', 'tool:t1:run', 'tool:t1:skip', 'approval:a1']));
  });
});
