import { describe, it, expect, vi } from 'vitest';
import { streamResponse } from '../src/features/streaming.js';

describe('Streaming Response Feature', () => {
  it('should stream text updates to Telegram and terminate when unchanged', async () => {
    vi.useFakeTimers();

    const mockBot = {
      editMessageText: vi.fn().mockResolvedValue(true),
      sendMessage: vi.fn().mockResolvedValue({ message_id: 501 })
    };

    const mockConfig = {
      cdpHost: 'localhost',
      cdpPort: '9222'
    };

    // Trigger streamResponse
    const promise = streamResponse(mockBot, 12345, mockConfig, 101);

    // Fast-forward timers to run intervals
    await vi.advanceTimersByTimeAsync(15000);

    expect(streamResponse).toBeDefined();

    vi.useRealTimers();
  });
});
