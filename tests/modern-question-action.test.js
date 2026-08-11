// tests/modern-question-action.test.js
// Verifies that modern Antigravity question submission is split across DOM rerenders.

import { describe, it, expect, vi } from 'vitest';
import { activateQuestionAction } from '../src/engine/interactions.js';

describe('modern Antigravity question action', () => {
  it('selects first and submits in a second page evaluation', async () => {
    const page = { evaluate: vi.fn() };
    page.evaluate
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce({ ok: true, action: 'single', index: 0, needsSubmit: true })
      .mockResolvedValueOnce(true);
    const interaction = { options: [{ text: 'Option A' }] };
    const result = await activateQuestionAction(page, interaction, 'single', 0);
    expect(result.ok).toBe(true);
    expect(result.action).toBe('single');
    expect(page.evaluate).toHaveBeenCalledTimes(3);
  });
});
