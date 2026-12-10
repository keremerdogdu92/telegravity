import { describe, it, expect, vi } from 'vitest';
import { normalizeExtractedState } from '../src/engine/state-extractor.js';
import { formatFrozenSummary } from '../src/features/progress-formatter.js';
import { parseUsageText, formatUsageMessage } from '../src/features/usage.js';
import { attachFileToComposer } from '../src/features/attachments.js';

describe('Context usage, /usage quota, and attachments', () => {
  it('normalizes contextUsage and displays it in the frozen progress summary', () => {
    const state = normalizeExtractedState({
      active: false,
      messages: [{ id: 'a:0', role: 'assistant', text: 'Done', worked: 'Worked for 6s' }],
      contextUsage: { percent: 82, label: 'Context window 82% full' }
    });
    expect(state.contextUsage.percent).toBe(82);

    const summary = formatFrozenSummary({
      elapsedMs: 6000,
      worked: 'Worked for 6s',
      planSteps: [],
      toolCalls: [],
      thoughtHeader: null,
      contextUsage: state.contextUsage
    }, { outcome: 'completed' });
    expect(summary).toContain('Context %82');
    expect(summary).toContain('/compact');
  });

  it('parses Antigravity View Usage text into structured quota groups', () => {
    const sample = `
Usage
Gemini Models
Weekly limit
62% left
Resets in 4d 18h
5h limit
42% left
Resets in 1h 31m
Claude and GPT models
Weekly limit
50% left
Resets in 5d 21h
5h limit
100% left
Google AI Pro
Higher limits on AI Ultra
`;
    const parsed = parseUsageText(sample);
    expect(parsed.plan).toBe('Google AI Pro');
    expect(parsed.groups).toHaveLength(2);
    expect(parsed.groups[0].name).toBe('Gemini Models');
    expect(parsed.groups[0].limits[0]).toMatchObject({ name: 'Weekly limit', percentLeft: 62, resetsIn: '4d 18h' });
    expect(parsed.groups[0].limits[1]).toMatchObject({ name: '5h limit', percentLeft: 42, resetsIn: '1h 31m' });
    expect(parsed.groups[1].name).toBe('Claude and GPT models');

    const card = formatUsageMessage(parsed, { activeModel: 'Gemini 4 Neon Medium', contextUsage: { percent: 80 } });
    expect(card).toContain('Gemini Models');
    expect(card).toContain('%62');
    expect(card).toContain('**Context:** %80');
  });

  it('uploads a downloaded file via Antigravity hidden file input', async () => {
    const uploadFile = vi.fn().mockResolvedValue(undefined);
    const page = { $: vi.fn().mockResolvedValue({ uploadFile }) };
    const res = await attachFileToComposer(page, 'C:\\temp\\test.png');
    expect(res.ok).toBe(true);
    expect(page.$).toHaveBeenCalledWith('input[type="file"]');
    expect(uploadFile).toHaveBeenCalledWith('C:\\temp\\test.png');
  });
});
