// tests/voice.test.js
// Verifies that transcribed voice input enters the same Antigravity lifecycle as typed prompts.

import { describe, it, expect, vi } from 'vitest';
import { handleVoiceMessage, transcribeVoice } from '../src/features/voice.js';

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
    const result = await handleVoiceMessage(bot, { chat: { id: 1 }, voice: { file_id: 'voice' } }, { geminiApiKey: null, whisperApiKey: null });
    expect(result.code).toBe('VOICE_API_KEY_MISSING');
  });

  it('accepts GEMINI_API_KEY without requiring OPENAI_API_KEY or ffmpeg', async () => {
    const bot = {
      getFile: vi.fn().mockResolvedValue({ file_path: 'voice/file_1.oga' })
    };
    const audioBytes = new Uint8Array([79, 103, 103, 83]).buffer;
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => audioBytes })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Selam TeleGravity' }] } }] })
      });
    const execFile = vi.fn();

    const text = await transcribeVoice(
      bot,
      { voice: { file_id: 'f1' } },
      { token: 'bot-tok', geminiApiKey: 'gem-key', lang: 'tr' },
      { fetchImpl, execFile }
    );
    expect(text).toBe('Selam TeleGravity');
    expect(execFile).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][0]).toContain('generativelanguage.googleapis.com');
    expect(fetchImpl.mock.calls[1][0]).toContain('gemini-3.5-flash-lite');
  });

  it('retries once on transient fetch failed network errors', async () => {
    const bot = { getFile: vi.fn().mockResolvedValue({ file_path: 'voice/file_2.oga' }) };
    const audioBytes = new Uint8Array([79, 103, 103, 83]).buffer;
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => audioBytes })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Tekrar dene' }] } }] })
      });

    const text = await transcribeVoice(
      bot,
      { voice: { file_id: 'f2' } },
      { token: 'bot-tok', geminiApiKey: 'gem-key', lang: 'tr' },
      { fetchImpl }
    );
    expect(text).toBe('Tekrar dene');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
