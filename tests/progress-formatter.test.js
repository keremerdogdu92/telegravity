import { describe, it, expect } from 'vitest';
import { ProgressAccumulator, formatLiveProgress, formatFrozenSummary } from '../src/features/progress-formatter.js';

describe('ProgressFormatter & ProgressAccumulator', () => {
  it('accumulates plan steps and tools and renders clean live and frozen summaries', () => {
    const acc = new ProgressAccumulator(1000);
    acc.update({
      status: 'thinking',
      active: true,
      activityText: 'Running npm test',
      latestAssistant: { text: '', thought: { header: 'Thinking...', text: 'Checking tests', live: true }, worked: null },
      progress: {
        planSteps: [
          { text: 'Write tests', status: 'done' },
          { text: 'Implement fix', status: 'active' }
        ],
        toolCalls: [{ label: 'Run npm test', status: 'running' }]
      }
    });

    const live = formatLiveProgress(acc.snapshot(6000));
    expect(live).toContain('⏳');
    expect(live).toContain('Write tests');
    expect(live).toContain('Implement fix');
    expect(live).toContain('Run npm test');

    acc.update({
      status: 'idle',
      active: false,
      latestAssistant: { text: 'All done!', thought: { header: 'Thought for 3s', text: null, live: false }, worked: 'Worked for 8s' },
      progress: {
        planSteps: [
          { text: 'Write tests', status: 'done' },
          { text: 'Implement fix', status: 'done' }
        ],
        toolCalls: [{ label: 'Run npm test', status: 'done' }],
        worked: 'Worked for 8s'
      }
    });

    const frozen = formatFrozenSummary(acc.snapshot(9000), { outcome: 'completed' });
    expect(frozen).toContain('✅ Süreç Özeti');
    expect(frozen).toContain('Worked for 8s');
    expect(frozen).toContain('2/2');
    expect(frozen).toContain('Run npm test');
  });
});
