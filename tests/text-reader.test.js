import { describe, it, expect } from 'vitest';
import { readLastAgentResponse } from '../src/engine/text-reader.js';

describe('Text Reader Module', () => {
  it('should extract the last agent response text from page DOM', async () => {
    // Fake Puppeteer page object
    const mockPage = {
      evaluate: async (fn) => {
        // Evaluate fonksiyonunun DOM simülasyon çıktısını taklit et
        return {
          text: 'Antigravity yanıtı metni.',
          isComplete: true
        };
      }
    };

    const result = await readLastAgentResponse(mockPage);
    expect(result).toBeDefined();
    expect(result.text).toBe('Antigravity yanıtı metni.');
    expect(result.isComplete).toBe(true);
  });

  it('should return empty text and isComplete false when no response exists', async () => {
    const mockPage = {
      evaluate: async () => ({ text: '', isComplete: false })
    };

    const result = await readLastAgentResponse(mockPage);
    expect(result.text).toBe('');
    expect(result.isComplete).toBe(false);
  });
});
