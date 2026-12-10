import { beforeEach, describe, it, expect, vi } from 'vitest';
import { pausePrompts, resumePrompts, getControlState, resetControlState } from '../src/engine/control-state.js';
import { stopExecution } from '../src/engine/actions.js';
import { handleUserMessage } from '../src/bot/messages.js';

beforeEach(() => resetControlState());

describe('emergency controls', () => {
  it('pauses and resumes new prompt acceptance', () => {
    expect(getControlState().paused).toBe(false);
    pausePrompts();
    expect(getControlState().paused).toBe(true);
    expect(getControlState().pausedAt).toEqual(expect.any(Number));
    resumePrompts();
    expect(getControlState()).toEqual({ paused: false, pausedAt: null });
  });

  it('blocks text/voice routing while paused without touching Antigravity', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) };
    await handleUserMessage(bot, { chat: { id: 123 }, text: 'do work', message_thread_id: 55 }, {}, { getControlState: () => ({ paused: true }) });
    expect(bot.sendMessage).toHaveBeenCalledWith(123, expect.stringContaining('paused'), { message_thread_id: 55 });
  });
  it('uses Antigravity stop execution control when available', async () => {
    const page = {
      evaluate: vi.fn(async (fn) => {
        expect(String(fn)).toContain('stop execution');
        expect(String(fn)).toContain('input-cancel-button');
        return { ok: true, action: 'stop-execution' };
      })
    };
    await expect(stopExecution(page)).resolves.toEqual({ ok: true, action: 'stop-execution' });
  });

  it('reports when no stop control is visible', async () => {
    const page = { evaluate: vi.fn().mockResolvedValue({ ok: false, code: 'STOP_CONTROL_NOT_FOUND' }) };
    await expect(stopExecution(page)).resolves.toEqual({ ok: false, code: 'STOP_CONTROL_NOT_FOUND' });
  });
});
