// tests/interactions.test.js
// Reproduces the historical approval-index bug and verifies stable filtered interaction identities.

import { describe, it, expect } from 'vitest';
import { discoverApprovals, questionId, toolRequestId } from '../src/engine/interactions.js';

function element(text) {
  return { innerText: text, textContent: text, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } };
}

describe('stable approval identities', () => {

  it('namespaces question and tool identities by conversation', () => {
    const options = [{ index: 0, text: 'A' }];
    expect(questionId('Choose', options, 'conv-a')).not.toBe(questionId('Choose', options, 'conv-b'));
    expect(toolRequestId('npm test', 'Run command?', 'conv-a')).not.toBe(toolRequestId('npm test', 'Run command?', 'conv-b'));
  });
  it('numbers approvals within the filtered approval collection, not the full DOM button list', async () => {
    const nodes = [element('Settings'), element('Allow once'), element('Open project'), element('Proceed')];
    const page = {
      evaluate: async (fn, selector, keywords) => {
        const previous = globalThis.document;
        globalThis.document = { querySelectorAll: () => nodes };
        try { return fn(selector, keywords); } finally { globalThis.document = previous; }
      }
    };
    const approvals = await discoverApprovals(page);
    expect(approvals.map((item) => item.index)).toEqual([0, 1]);
    expect(approvals[0].id).toContain('a0_');
    expect(approvals[1].id).toContain('a1_');
    expect(nodes[1].attrs['data-telegravity-approval-id']).toBe(approvals[0].id);
    expect(nodes[3].attrs['data-telegravity-approval-id']).toBe(approvals[1].id);
  });
});
