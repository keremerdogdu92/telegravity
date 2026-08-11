// tests/voice.test.js
// Verifies that transcribed voice input enters the same Antigravity lifecycle as typed prompts.

import { describe, it, expect, vi } from 'vitest';
import { handleVoiceMessage } from '../src/features/voice.js';

describe('voice lifecycle', () => {
  it('routes transcription into the shared response lifecycle', async () => {
    const bot = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 10 }),
      editMessageText: vi.fn().mockResolvedValue(true),
      deleteMessage: vi.fn().mockResolvedValue(true)
    };
    const runLifecycle = vi.fn().mockResolvedValue({ ok: true, text: 'done' });
    const result = await handleVoiceMessage(bot, { chat: { id: 1 }, message_thread_id: 7, voice: { file_id: 'voice' } },
      { whisperApiKey: 'key', token: 'token', lang: 'tr' },
      { transcribe: vi.fn().mockResolvedValue('Merhaba Antigravity'), runLifecycle });
    expect(result.ok).toBe(true);
    expect(runLifecycle).toHaveBeenCalledWith(bot, { chatId: 1, messageThreadId: 7 }, expect.any(Object), 'Merhaba Antigravity', {});
  });

  it('fails clearly when voice transcription is not configured', async () => {
    const bot = { sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }) };
    const result = await handleVoiceMessage(bot, { chat: { id: 1 }, voice: { file_id: 'voice' } }, { whisperApiKey: null });
    expect(result.code).toBe('VOICE_API_KEY_MISSING');
  });
});
