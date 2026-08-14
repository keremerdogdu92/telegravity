import { describe, it, expect, vi } from 'vitest';
import { scanPage, filterScope } from '../src/features/agent-supervisor.js';

describe('agent supervisor', () => {
  it('filters project and standalone conversation scopes', () => {
    const items = [
      { id: 'a', projectName: 'Alpha', scope: 'project' },
      { id: 'b', projectName: 'Beta', scope: 'project' },
      { id: 'c', projectName: null, scope: 'standalone' }
    ];
    expect(filterScope(items, { type: 'project', projectName: 'Alpha' }).map((x) => x.id)).toEqual(['a']);
    expect(filterScope(items, { type: 'standalone' }).map((x) => x.id)).toEqual(['c']);
  });

  it('scans each conversation and restores the original selection', async () => {
    const page = {};
    const navigation = {
      projects: [],
      conversations: [
        { id: 'a', title: 'Original', selected: true, projectName: 'Alpha', scope: 'project' },
        { id: 'b', title: 'Worker', selected: false, projectName: 'Alpha', scope: 'project' }
      ]
    };
    const openConversation = vi.fn().mockResolvedValue({ ok: true });
    const states = [
      { status: 'idle', active: false, approvals: [] },
      { status: 'waiting_tool', active: false, toolRequest: { id: 't' }, approvals: [] }
    ];
    const result = await scanPage(page, { type: 'project', projectName: 'Alpha' }, {
      prepareScope: vi.fn().mockResolvedValue(undefined),
      discoverNavigation: vi.fn().mockResolvedValue(navigation),
      openConversation,
      extractAgentState: vi.fn().mockImplementation(async () => states.shift()),
      delay: vi.fn().mockResolvedValue(undefined)
    });

    expect(result.scanned).toBe(2);
    expect(result.originalConversationId).toBe('a');
    expect(result.agents[0]).toMatchObject({ id: 'a', status: 'idle', attention: 0 });
    expect(result.agents[1]).toMatchObject({ id: 'b', status: 'waiting_tool', attention: 1 });
    expect(openConversation.mock.calls.map((call) => call[1])).toEqual(['b', 'a']);
  });

  it('keeps scanning when one conversation cannot be mounted', async () => {
    const result = await scanPage({}, null, {
      prepareScope: vi.fn(),
      discoverNavigation: vi.fn().mockResolvedValue({ conversations: [{ id: 'x', title: 'X', selected: false }] }),
      openConversation: vi.fn().mockResolvedValue({ ok: false, code: 'CONVERSATION_NOT_FOUND' }),
      extractAgentState: vi.fn(),
      delay: vi.fn()
    });
    expect(result.agents[0]).toMatchObject({ id: 'x', status: 'unavailable', error: 'CONVERSATION_NOT_FOUND' });
  });
  it('defers scanning while the currently mounted conversation is actively executing', async () => {
    const openConversation = vi.fn();
    const result = await scanPage({}, null, {
      prepareScope: vi.fn(),
      discoverNavigation: vi.fn().mockResolvedValue({ conversations: [{ id: 'active', title: 'Running', selected: true }] }),
      openConversation,
      extractAgentState: vi.fn().mockResolvedValue({ status: 'thinking', active: true, approvals: [] }),
      delay: vi.fn()
    });
    expect(result).toMatchObject({ deferred: true, reason: 'ACTIVE_EXECUTION', scanned: 1 });
    expect(result.agents[0]).toMatchObject({ id: 'active', status: 'thinking', active: true });
    expect(openConversation).not.toHaveBeenCalled();
  });

  it('returns bounded pagination metadata', async () => {
    const conversations = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, title: `C${i}`, selected: i === 0 }));
    const result = await scanPage({}, null, {
      offset: 5,
      maxConversations: 2,
      prepareScope: vi.fn(),
      discoverNavigation: vi.fn().mockResolvedValue({ conversations }),
      openConversation: vi.fn().mockResolvedValue({ ok: true }),
      extractAgentState: vi.fn().mockResolvedValue({ status: 'idle', active: false, approvals: [] }),
      delay: vi.fn()
    });
    expect(result).toMatchObject({ offset: 5, batchSize: 2, scanned: 2, total: 8, hasMore: true });
    expect(result.agents.map((x) => x.id)).toEqual(['c5', 'c6']);
  });

});
