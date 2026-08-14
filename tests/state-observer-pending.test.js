// tests/state-observer-pending.test.js
// Verifies that a mutation arriving during extraction is queued instead of dropped.

import { describe, it, expect, vi } from 'vitest';
import { AgentStateObserver } from '../src/engine/state-observer.js';

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

it('queues a second pull while the first extraction is in flight', async () => {
  const gate = deferred();
  const page = { evaluate: vi.fn().mockResolvedValue(true), exposeFunction: vi.fn(), isClosed: vi.fn(() => false) };
  const extractState = vi.fn()
    .mockImplementationOnce(async () => { await gate.promise; return { status: 'ready', active: false, activityText: null, messages: [] }; })
    .mockResolvedValue({ status: 'thinking', active: true, activityText: 'Working', messages: [] });
  const observer = new AgentStateObserver({ extractState });
  observer.running = true;
  observer.page = page;
  observer.onState = vi.fn();
  const first = observer._publishCurrentState();
  await Promise.resolve();
  await observer._publishCurrentState();
  gate.resolve();
  await first;
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(extractState).toHaveBeenCalledTimes(2);
  expect(observer.onState).toHaveBeenCalledTimes(2);
});