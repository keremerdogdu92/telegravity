// tests/navigation.test.js
import { describe, it, expect } from 'vitest';
import { discoverNavigation, openConversation, openProject } from '../src/engine/navigation.js';

describe('Antigravity navigation', () => {
  it('preserves Antigravity cascade IDs instead of truncating conversation titles', async () => {
    const page = { evaluate: async () => ({
      projects: [],
      conversations: [{ id: '63564620-394c-4b82-a769-cae92f9fce26', title: 'A very long conversation title that must never be truncated', selected: true, pinned: false }]
    }) };
    const result = await discoverNavigation(page);
    expect(result.conversations[0].id).toBe('63564620-394c-4b82-a769-cae92f9fce26');
    expect(result.conversations[0].title).toContain('must never be truncated');
  });

  it('returns explicit failure when an exact conversation ID is missing', async () => {
    const page = { evaluate: async () => ({ ok: false, code: 'CONVERSATION_NOT_FOUND' }) };
    expect(await openConversation(page, 'missing-id')).toEqual({ ok: false, code: 'CONVERSATION_NOT_FOUND' });
  });

  it('returns explicit failure when a project is missing', async () => {
    const page = { evaluate: async () => ({ ok: false, code: 'PROJECT_NOT_FOUND' }) };
    expect(await openProject(page, 'Missing Project')).toEqual({ ok: false, code: 'PROJECT_NOT_FOUND' });
  });

  it('falls back to querying all sidebar conversation rows when no Projects header exists', async () => {
    let discoverFnSource = '';
    const page = {
      evaluate: async (fn) => {
        const src = String(fn);
        if (src.includes('conversation-row-sidebar')) discoverFnSource = src;
        return { projects: [], conversations: [] };
      }
    };
    await discoverNavigation(page);
    expect(discoverFnSource).toContain('querySelectorAll(\'[data-testid="conversation-row-sidebar"]\')');
  });

  it('discovers Antigravity 2.0 project-header nodes and supports project-scoped new conversation', async () => {
    let discoverSrc = '';
    let openProjSrc = '';
    const page = {
      evaluate: async (fn) => {
        const src = String(fn);
        if (src.includes('conversation-row-sidebar')) discoverSrc = src;
        if (src.includes('PROJECT_NOT_FOUND')) openProjSrc = src;
        return { projects: [], conversations: [], ok: true };
      }
    };
    await discoverNavigation(page);
    await openProject(page, 'Fisora');
    expect(discoverSrc).toContain('[data-testid="project-header"]');
    expect(discoverSrc).toContain('[data-testid="project-header-name"]');
    expect(discoverSrc).toContain('scrollHeight');
    expect(openProjSrc).toContain('[data-testid="project-header"]');
    expect(openProjSrc).toContain('scrollTop');
  });
});