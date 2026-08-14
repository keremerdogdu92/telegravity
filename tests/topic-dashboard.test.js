// tests/topic-dashboard.test.js
// Verifies compact project-topic controls and active conversation status rendering.

import { describe, it, expect } from 'vitest';
import { buildTopicDashboard } from '../src/features/topic-dashboard.js';

describe('topic dashboard', () => {
  it('renders project context, active conversation and control buttons', () => {
    const view = buildTopicDashboard({
      type: 'project',
      projectName: 'Project Alpha',
      activeConversationId: 'abc',
      activeConversationTitle: 'Auth refactor'
    }, { status: 'waiting_tool' });

    expect(view.text).toContain('Project Alpha');
    expect(view.text).toContain('Auth refactor');
    expect(view.text).toContain('Needs tool action');
    expect(view.text).toContain('Accepting prompts');
    expect(view.keyboard.flat().map((item) => item.callback_data)).toEqual([
      'topic:conversations', 'topic:new', 'topic:inbox', 'topic:agents', 'topic:control-pause', 'topic:control-stop', 'topic:dashboard'
    ]);
  });
});
