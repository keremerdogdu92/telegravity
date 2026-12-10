// src/features/voice.js
// Transcribes Telegram voice messages via Gemini (native OGG, no ffmpeg) or OpenAI Whisper, then routes text through the shared Antigravity lifecycle.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { runPromptLifecycle } = require('./response-lifecycle');

async function fetchWithRetry(fetchImpl, url, options = undefined, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchImpl(url, options);
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  const cause = lastError?.cause?.code || lastError?.cause?.message || '';
  const detail = cause ? ` (${cause})` : '';
  throw new Error(`${lastError?.message || 'fetch failed'}${detail}`);
}

async function transcribeWithGemini(audioBuffer, config, fetchImpl = fetch) {
  const model = config.geminiVoiceModel || 'gemini-3.5-flash-lite';
  const langLabel = config.lang === 'tr' ? 'Turkish' : 'English';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const res = await fetchWithRetry(fetchImpl, url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: `Transcribe this voice message verbatim in ${langLabel}. Return only the exact spoken words with natural punctuation, no extra commentary or labels.` },
          { inline_data: { mime_type: 'audio/ogg', data: audioBuffer.toString('base64') } }
        ]
      }]
    })
  });
  if (!res.ok) throw new Error(`Gemini transcription failed (${res.status}): ${await res.text()}`);
  const result = await res.json();
  const parts = result?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('').trim();
}

async function transcribeWithWhisper(audioBuffer, config, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const execFile = deps.execFile || execFileSync;
  const id = crypto.randomUUID();
  const tempOga = path.join(os.tmpdir(), `telegravity-${id}.oga`);
  const tempWav = path.join(os.tmpdir(), `telegravity-${id}.wav`);
  try {
    fs.writeFileSync(tempOga, audioBuffer);
    try {
      execFile('ffmpeg', ['-i', tempOga, '-ar', '16000', '-ac', '1', tempWav, '-y'], { stdio: 'pipe' });
    } catch (error) {
      throw new Error(`ffmpeg conversion failed. Ensure ffmpeg is installed and on PATH. ${error.message || error}`);
    }

    const formData = new FormData();
    formData.append('file', new Blob([fs.readFileSync(tempWav)], { type: 'audio/wav' }), 'voice.wav');
    formData.append('model', 'whisper-1');
    formData.append('language', config.lang === 'tr' ? 'tr' : 'en');
    const whisperRes = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.whisperApiKey}` },
      body: formData
    });
    if (!whisperRes.ok) throw new Error(`Whisper transcription failed (${whisperRes.status}): ${await whisperRes.text()}`);
    const result = await whisperRes.json();
    return (result.text || '').trim();
  } finally {
    for (const file of [tempOga, tempWav]) {
      try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch {}
    }
  }
}

async function transcribeVoice(bot, msg, config, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const fileInfo = await bot.getFile(msg.voice.file_id);
  const downloadUrl = `https://api.telegram.org/file/bot${config.token}/${fileInfo.file_path}`;
  const response = await fetchWithRetry(fetchImpl, downloadUrl);
  if (!response.ok) throw new Error(`Telegram voice download failed (${response.status}).`);
  const audioBuffer = Buffer.from(await response.arrayBuffer());

  if (config.geminiApiKey) {
    return transcribeWithGemini(audioBuffer, config, fetchImpl);
  }
  return transcribeWithWhisper(audioBuffer, config, deps);
}

async function handleVoiceMessage(bot, msg, config, deps = {}) {
  const chatId = msg.chat.id;
  if (!config.geminiApiKey && !config.whisperApiKey) {
    await bot.sendMessage(chatId, 'Voice input requires GEMINI_API_KEY (recommended, free tier) or OPENAI_API_KEY in .env.', { message_thread_id: msg.message_thread_id });
    return { ok: false, code: 'VOICE_API_KEY_MISSING' };
  }

  const status = await bot.sendMessage(chatId, '\uD83C\uDFA4 Transcribing voice message...', { message_thread_id: msg.message_thread_id });
  try {
    const transcribe = deps.transcribe || transcribeVoice;
    const text = await transcribe(bot, msg, config, deps);
    if (!text) throw new Error('No speech could be recognized.');
    await bot.editMessageText(`\uD83C\uDFA4 Heard: ${text}`, { chat_id: chatId, message_id: status.message_id }).catch(() => {});
    await bot.deleteMessage(chatId, status.message_id).catch(() => {});
    const lifecycle = deps.runLifecycle || runPromptLifecycle;
    return lifecycle(bot, { chatId, messageThreadId: msg.message_thread_id }, config, text, deps.lifecycleDeps || {});
  } catch (error) {
    await bot.editMessageText(`Voice command failed: ${error.message}`, { chat_id: chatId, message_id: status.message_id }).catch(() => {});
    return { ok: false, code: 'VOICE_FAILED', error: error.message };
  }
}

module.exports = { handleVoiceMessage, transcribeVoice, transcribeWithGemini };
