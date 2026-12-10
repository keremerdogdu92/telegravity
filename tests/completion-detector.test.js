import { describe, it, expect } from 'vitest';
import { CompletionDetector } from '../src/features/completion-detector.js';

describe('CompletionDetector (semantic + adaptive quiet window)', () => {
  it('selects fast 350ms settle window when strong terminal DOM signals are present', () => {
    const detector = new CompletionDetector({ assistantCount: 1, latestAssistantId: 'a:0', latestAssistantText: 'old' });
    const decision = detector.evaluate({
      status: 'idle',
      active: false,
      messages: [
        { id: 'a:0', role: 'assistant', text: 'old' },
        { id: 'a:1', role: 'assistant', text: 'Final answer', worked: 'Worked for 5s' }
      ],
      latestAssistant: { id: 'a:1', role: 'assistant', text: 'Final answer', worked: 'Worked for 5s' },
      signals: { hasCancelButton: false, hasSendReady: true, hasWorkedFor: true, hasResponseToolbar: true },
      progress: { planSteps: [], toolCalls: [] }
    });
    expect(decision.phase).toBe('SETTLING');
    expect(decision.quietWindowMs).toBe(350);
  });

  it('uses extended 2800ms corridor when tools ran but terminal signals have not appeared yet', () => {
    const detector = new CompletionDetector({ assistantCount: 0, latestAssistantId: null, latestAssistantText: '' });
    // First: active with tool call
    const d1 = detector.evaluate({
      status: 'thinking',
      active: true,
      messages: [{ id: 'a:0', role: 'assistant', text: 'Running tests...' }],
      latestAssistant: { id: 'a:0', role: 'assistant', text: 'Running tests...' },
      signals: { hasCancelButton: true, hasRunningTool: true },
      progress: { planSteps: [], toolCalls: [{ label: 'Run tests', status: 'running' }] }
    });
    expect(d1.phase).toBe('ACTIVE');

    // Next: brief lull between tools (no worked-for, no toolbar yet)
    const d2 = detector.evaluate({
      status: 'idle',
      active: false,
      messages: [{ id: 'a:0', role: 'assistant', text: 'Running tests...' }],
      latestAssistant: { id: 'a:0', role: 'assistant', text: 'Running tests...' },
      signals: { hasCancelButton: false, hasSendReady: true, hasWorkedFor: false, hasResponseToolbar: false },
      progress: { planSteps: [], toolCalls: [{ label: 'Run tests', status: 'done' }] }
    });
    expect(d2.phase).toBe('SETTLING');
    expect(d2.quietWindowMs).toBe(2800);
  });

  it('enters BLOCKED when waiting for user approval or question and cancels settle', () => {
    const detector = new CompletionDetector({ assistantCount: 0, latestAssistantId: null, latestAssistantText: '' });
    const d = detector.evaluate({
      status: 'waiting_question',
      active: false,
      messages: [{ id: 'a:0', role: 'assistant', text: 'Pick one' }],
      latestAssistant: { id: 'a:0', role: 'assistant', text: 'Pick one' },
      signals: { hasPendingInteraction: true },
      progress: { planSteps: [], toolCalls: [] }
    });
    expect(d.phase).toBe('BLOCKED');
    expect(d.quietWindowMs).toBeNull();
  });
});
