import { describe, it, expect } from 'vitest';
import { getQuestionModal } from '../src/engine/scrapers.js';

describe('Question Modal Scraper', () => {
  it('should parse single choice radio question from DOM', async () => {
    const mockPage = {
      evaluate: async () => ({
        found: true,
        question: 'Layout yapısı nasıl olsun?',
        options: [
          { text: 'Tek box, 2 sütun', selected: false, index: 0 },
          { text: '2 satır, tek sütun', selected: false, index: 1 }
        ],
        isMultiSelect: false
      })
    };

    const modal = await getQuestionModal(mockPage);
    expect(modal.found).toBe(true);
    expect(modal.question).toBe('Layout yapısı nasıl olsun?');
    expect(modal.options.length).toBe(2);
    expect(modal.isMultiSelect).toBe(false);
  });
});
