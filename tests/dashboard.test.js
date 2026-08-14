// tests/dashboard.test.js
import { describe, it, expect } from 'vitest';
import { buildAgentsView, buildSupervisedAgentsView, buildInboxView } from '../src/features/dashboard.js';

describe('dashboard views', () => {
  it('marks only selected conversation with live state and reports scope counts', () => {
    const view = buildAgentsView({ conversations: [
      { id: 'conv-a', title: 'Active', selected: true },
      { id: 'conv-b', title: 'Background', selected: false }
    ] }, { status: 'thinking', active: true, activityText: 'Working', approvals: [] }, { type: 'project', projectName: 'Demo' });
    expect(view.text).toContain('2 visible · 1 active · 1 background');
    expect(view.text).toContain('📁 Demo');
    expect(view.text).toContain('Active — thinking');
    expect(view.text).toContain('Background — background / not mounted');
    expect(view.keyboard.flat().map((x) => x.callback_data)).toEqual(expect.arrayContaining(['nav:conversation:conv-a', 'topic:agents-refresh', 'topic:dashboard']));
  });

  it('summarizes actionable question, tool and approval items', () => {
    const view = buildInboxView({
      question: { id: 'q1', title: 'Choose an option', multi: false, options: [{ index: 0, text: 'A' }] },
      toolRequest: { id: 't1', title: 'Run command?', command: 'npm test', canRun: true, canSkip: true },
      approvals: [{ id: 'a1', text: 'Allow project' }]
    }, { type: 'standalone' });
    expect(view.text).toContain('3 pending · 1 question · 1 tool · 1 approval');
    expect(view.text).toContain('💬 Standalone');
    expect(view.keyboard.flat().map((item) => item.callback_data)).toEqual(expect.arrayContaining(['question:q1:single:0', 'tool:t1:run', 'tool:t1:skip', 'approval:a1', 'topic:inbox-refresh', 'topic:dashboard']));
  });
  it('renders supervised per-conversation states and attention counts', () => {
    const view = buildSupervisedAgentsView({ agents: [
      { id: 'a', title: 'Ready agent', status: 'idle', attention: 0 },
      { id: 'b', title: 'Needs tool', status: 'waiting_tool', attention: 1 }
    ], offset: 5, batchSize: 5, total: 12, hasMore: true }, { type: 'project', projectName: 'Demo' });
    expect(view.text).toContain('2 scanned');
    expect(view.text).toContain('1 need attention');
    expect(view.text).toContain('Needs tool - waiting tool | 1 attention');
    expect(view.text).toContain('6-7 of 12');
    expect(view.text).toContain('UI selection restored after scan');
    expect(view.keyboard.flat().map((item) => item.callback_data)).toEqual(expect.arrayContaining(['topic:agents-page:0', 'topic:agents-page:5', 'topic:agents-page:10']));
  });

});