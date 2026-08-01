import { describe, it, expect, vi } from 'vitest';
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

describe('DOM Watcher Engine', () => {
  it('should detect question modal and trigger inline keyboard notification', async () => {
    const { checkDOMChanges } = await import('../src/engine/watcher.js');
    const mockBot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 301 })
    };
    const mockPage = {
      evaluate: async () => ({
        found: true,
        question: 'Veritabanı türü ne olsun?',
        options: [
          { text: 'PostgreSQL', selected: false, index: 0 },
          { text: 'SQLite', selected: false, index: 1 }
        ],
        isMultiSelect: false
      })
    };

    const detected = await checkDOMChanges(mockPage, mockBot, 12345);
    expect(detected).toBe(true);
    expect(mockBot.sendMessage).toHaveBeenCalledTimes(1);
    const lastCall = mockBot.sendMessage.mock.calls[0];
    expect(lastCall[1]).toContain('Veritabanı türü ne olsun?');
  });

  it('should include Submit and Skip buttons for multi-select questions', async () => {
    const { checkDOMChanges } = await import('../src/engine/watcher.js');
    const mockBot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 302 })
    };
    const mockPage = {
      evaluate: async () => ({
        found: true,
        question: 'Hangi özellikleri ekleyelim?',
        options: [
          { text: 'Auth', selected: false, index: 0 },
          { text: 'Logging', selected: false, index: 1 }
        ],
        isMultiSelect: true
      })
    };

    await checkDOMChanges(mockPage, mockBot, 12345);
    const lastCallArgs = mockBot.sendMessage.mock.calls[0][2];
    const inlineKeyboard = lastCallArgs.reply_markup.inline_keyboard;
    const actionRow = inlineKeyboard[inlineKeyboard.length - 1];
    
    expect(actionRow[0].text).toContain('Gönder');
    expect(actionRow[1].text).toContain('Atla');
    expect(actionRow[0].callback_data).toBe('q_submit');
    expect(actionRow[1].callback_data).toBe('q_skip');
  });
});
