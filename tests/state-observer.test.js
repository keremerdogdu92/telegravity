// tests/state-observer.test.js
// Verifies observer injection, state deduplication, and heartbeat recovery without a live Antigravity renderer.

import { describe, it, expect, vi } from 'vitest';
import { AgentStateObserver } from '../src/engine/state-observer.js';

function createPage() {
  let exposed = null;
  return {
    exposeFunction: vi.fn(async (_name, fn) => { exposed = fn; }),
    evaluate: vi.fn().mockResolvedValue(true),
    isClosed: vi.fn(() => false),
    emitMutation: async () => exposed?.()
  };
}

describe('AgentStateObserver', () => {
  it('publishes the initial state and deduplicates identical mutation states', async () => {
    const page = createPage();
    const sessionManager = { getPage: vi.fn().mockResolvedValue(page) };
    const extractState = vi.fn().mockResolvedValue({ status: 'idle', active: false, activityText: null, messages: [] });
    const onState = vi.fn();
    const observer = new AgentStateObserver({ sessionManager, extractState, heartbeatMs: 60000 });

    await observer.start({ cdpHost: '127.0.0.1', cdpPort: '9333' }, onState);
    await page.emitMutation();

    expect(page.exposeFunction).toHaveBeenCalledTimes(1);
    expect(onState).toHaveBeenCalledTimes(1);
    await observer.stop();
  });

  it('publishes when structured state changes', async () => {
    const page = createPage();
    const sessionManager = { getPage: vi.fn().mockResolvedValue(page) };
    const extractState = vi.fn()
      .mockResolvedValueOnce({ status: 'ready', active: false, activityText: null, messages: [] })
      .mockResolvedValueOnce({ status: 'thinking', active: true, activityText: 'Working.', messages: [{ id: 'assistant:0', role: 'assistant', text: '' }] });
    const onState = vi.fn();
    const observer = new AgentStateObserver({ sessionManager, extractState, heartbeatMs: 60000 });

    await observer.start({ cdpHost: '127.0.0.1', cdpPort: '9333' }, onState);
    await page.emitMutation();

    expect(onState).toHaveBeenCalledTimes(2);
    expect(onState.mock.calls[1][0].status).toBe('thinking');
    await observer.stop();
  });

  it('recovers cleanly when __telegravityStateChanged binding already exists from a previous run', async () => {
    let bindingExists = true;
    const page = {
      removeExposedFunction: vi.fn(async () => { bindingExists = false; }),
      exposeFunction: vi.fn(async (name) => {
        if (bindingExists) throw new Error(`Failed to add page binding with name ${name}: window['${name}'] already exists!`);
      }),
      evaluate: vi.fn().mockResolvedValue(true),
      isClosed: vi.fn(() => false)
    };
    const sessionManager = { getPage: vi.fn().mockResolvedValue(page) };
    const extractState = vi.fn().mockResolvedValue({ status: 'idle', active: false, activityText: null, messages: [] });
    const observer = new AgentStateObserver({ sessionManager, extractState, heartbeatMs: 60000 });

    await expect(observer.start({ cdpHost: '127.0.0.1', cdpPort: '9333' }, vi.fn())).resolves.not.toThrow();
    expect(page.removeExposedFunction).toHaveBeenCalledWith('__telegravityStateChanged');
    await observer.stop();
  });
});
