import { describe, it, expect, vi, beforeEach } from 'vitest';
const {
  formatPinnedStatusMessage,
  syncPinnedStatus,
  handlePinnedStatusCallback,
  resetPinnedStatusStateForTests,
  updateCachedQuota
} = require('../src/features/pinned-status');

describe('pinned live status (context & quota)', () => {
  beforeEach(() => {
    resetPinnedStatusStateForTests();
  });

  it('formats topic label, conversation, model, context bar, and compact quota limits', () => {
    const { text, contentKey } = formatPinnedStatusMessage({
      topicLabel: 'Fisora',
      conversationTitle: 'Banka Ekstreleri UI/UX Tasarımı',
      activeModel: 'Gemini 3.1 Pro (High)',
      contextUsage: { percent: 84 },
      quota: {
        plan: 'Google AI Pro',
        groups: [
          {
            name: 'Gemini Models',
            limits: [
              { name: '5h limit', percentLeft: 90, resetsIn: '4h' },
              { name: 'Weekly limit', percentLeft: 78, resetsIn: '5d' }
            ]
          },
          {
            name: 'Claude and GPT models',
            limits: [
              { name: '5h limit', percentLeft: 100, resetsIn: '5h' }
            ]
          }
        ]
      },
      now: new Date('2026-12-12T00:55:00')
    });

    expect(text).toContain('Canlı Durum — Fisora');
    expect(text).toContain('Banka Ekstreleri UI/UX Tasarımı');
    expect(text).toContain('Gemini 3.1 Pro (High)');
    expect(text).toContain('%84');
    expect(text).toContain('⚠️');
    expect(text).toContain('Gemini');
    expect(text).toContain('5h %90');
    expect(text).toContain('Haftalık %78');
    expect(text).toContain('Claude');
    expect(text).toContain('5h %100');
    expect(text).toContain('00:55');
    expect(contentKey).not.toContain('00:55');
  });

  it('creates and silently pins a status message on first sync, then edits in place on change', async () => {
    const sent = [];
    const pinned = [];
    const edited = [];
    const bot = {
      sendMessage: vi.fn(async (chatId, text, opts) => {
        sent.push({ chatId, text, opts });
        return { message_id: 700 };
      }),
      pinChatMessage: vi.fn(async (chatId, messageId, opts) => {
        pinned.push({ chatId, messageId, opts });
      }),
      editMessageText: vi.fn(async (text, opts) => {
        edited.push({ text, opts });
      })
    };

    const fetchUsage = vi.fn(async () => ({
      ok: true,
      activeModel: 'Gemini 3 Pro',
      contextUsage: { percent: 25 },
      parsed: {
        plan: 'Google AI Pro',
        groups: [{ name: 'Gemini Models', limits: [{ name: '5h limit', percentLeft: 95 }] }]
      }
    }));

    // 1. First sync: creates message + silently pins + fetches quota
    await syncPinnedStatus(
      bot,
      { chatId: -1001, messageThreadId: 114 },
      { cdpPort: 9333 },
      { topicLabel: 'Fisora', conversationTitle: 'Chat A', allowQuotaFetch: true, cooldownMs: 300000 },
      { fetchUsageSnapshot: fetchUsage }
    );

    expect(sent).toHaveLength(1);
    expect(sent[0].opts.message_thread_id).toBe(114);
    expect(sent[0].opts.reply_markup.inline_keyboard[0][0].callback_data).toBe('status:pin:refresh');
    expect(pinned).toEqual([{ chatId: -1001, messageId: 700, opts: { disable_notification: true } }]);
    expect(fetchUsage).toHaveBeenCalledTimes(1);

    // 2. Second sync within cooldown with SAME state -> skips editMessageText AND skips quota fetch
    await syncPinnedStatus(
      bot,
      { chatId: -1001, messageThreadId: 114 },
      { cdpPort: 9333 },
      {
        topicLabel: 'Fisora',
        conversationTitle: 'Chat A',
        state: { activeModel: 'Gemini 3 Pro', contextUsage: { percent: 25 } },
        allowQuotaFetch: true,
        cooldownMs: 300000
      },
      { fetchUsageSnapshot: fetchUsage }
    );

    expect(edited).toHaveLength(0);
    expect(fetchUsage).toHaveBeenCalledTimes(1);

    // 3. Third sync within cooldown with CHANGED context % -> edits in place, still respects quota cooldown
    await syncPinnedStatus(
      bot,
      { chatId: -1001, messageThreadId: 114 },
      { cdpPort: 9333 },
      {
        topicLabel: 'Fisora',
        conversationTitle: 'Chat A',
        state: { activeModel: 'Gemini 3 Pro', contextUsage: { percent: 48 } },
        allowQuotaFetch: true,
        cooldownMs: 300000
      },
      { fetchUsageSnapshot: fetchUsage }
    );

    expect(edited).toHaveLength(1);
    expect(edited[0].opts.message_id).toBe(700);
    expect(edited[0].text).toContain('%48');
    expect(fetchUsage).toHaveBeenCalledTimes(1);
  });

  it('re-creates and re-pins if Telegram reports the old pinned message was deleted', async () => {
    let nextId = 800;
    const bot = {
      sendMessage: vi.fn(async () => ({ message_id: ++nextId })),
      pinChatMessage: vi.fn(async () => {}),
      editMessageText: vi.fn(async () => {
        throw new Error('ETELEGRAM: 400 Bad Request: message to edit not found');
      })
    };

    updateCachedQuota({
      plan: 'Google AI Pro',
      groups: [{ name: 'Gemini Models', limits: [{ name: '5h limit', percentLeft: 80 }] }]
    });

    await syncPinnedStatus(
      bot,
      { chatId: -1001, messageThreadId: 50 },
      {},
      { topicLabel: 'Standalone', state: { activeModel: 'Gemini', contextUsage: { percent: 10 } } }
    );
    expect(bot.sendMessage).toHaveBeenCalledTimes(1);

    await syncPinnedStatus(
      bot,
      { chatId: -1001, messageThreadId: 50 },
      {},
      { topicLabel: 'Standalone', state: { activeModel: 'Gemini', contextUsage: { percent: 35 } } }
    );
    expect(bot.editMessageText).toHaveBeenCalledTimes(1);
    expect(bot.sendMessage).toHaveBeenCalledTimes(2);
    expect(bot.pinChatMessage).toHaveBeenCalledTimes(2);
  });

  it('forces fresh quota fetch and edit when user clicks the refresh button', async () => {
    const bot = {
      sendMessage: vi.fn(async () => ({ message_id: 901 })),
      pinChatMessage: vi.fn(async () => {}),
      editMessageText: vi.fn(async () => {}),
      answerCallbackQuery: vi.fn(async () => {})
    };
    const fetchUsage = vi.fn(async () => ({
      ok: true,
      activeModel: 'Claude Sonnet',
      contextUsage: { percent: 60 },
      parsed: {
        plan: 'Google AI Pro',
        groups: [{ name: 'Claude and GPT models', limits: [{ name: '5h limit', percentLeft: 70 }] }]
      }
    }));

    updateCachedQuota({
      plan: 'Google AI Pro',
      groups: [{ name: 'Gemini Models', limits: [{ name: '5h limit', percentLeft: 99 }] }]
    });

    await handlePinnedStatusCallback(
      bot,
      {
        id: 'cb-refresh-1',
        data: 'status:pin:refresh',
        message: { chat: { id: -1001 }, message_id: 901, message_thread_id: 114 }
      },
      { cdpPort: 9333 },
      { fetchUsageSnapshot: fetchUsage }
    );

    expect(bot.answerCallbackQuery).toHaveBeenCalledWith('cb-refresh-1', expect.objectContaining({ text: expect.stringContaining('Yenilen') }));
    expect(fetchUsage).toHaveBeenCalledTimes(1);
    expect(bot.editMessageText).toHaveBeenCalledTimes(1);
    expect(bot.editMessageText.mock.calls[0][0]).toContain('%60');
    expect(bot.editMessageText.mock.calls[0][0]).toContain('5h %70');
  });
});
