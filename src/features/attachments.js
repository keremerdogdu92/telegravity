// src/features/attachments.js
// Downloads Telegram photos/documents and uploads them directly into Antigravity's composer file input.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { withPage } = require('../engine/cdp');
const { runPromptLifecycle } = require('./response-lifecycle');

async function attachFileToComposer(page, filePath) {
  if (!page || !filePath) return { ok: false, code: 'INVALID_ATTACHMENT' };
  const fileInput = await page.$('input[type="file"]');
  if (!fileInput || typeof fileInput.uploadFile !== 'function') {
    return { ok: false, code: 'FILE_INPUT_NOT_FOUND' };
  }
  await fileInput.uploadFile(filePath);
  return { ok: true };
}

async function handleMediaMessage(bot, msg, config, deps = {}) {
  const chatId = msg.chat.id;
  const threadOpts = msg.message_thread_id !== undefined ? { message_thread_id: msg.message_thread_id } : {};
  const fetchImpl = deps.fetchImpl || fetch;
  const runWithPage = deps.withPage || withPage;
  const runLifecycle = deps.runPromptLifecycle || runPromptLifecycle;

  const photo = Array.isArray(msg.photo) && msg.photo.length > 0 ? msg.photo.at(-1) : null;
  const doc = msg.document || null;
  const fileId = photo?.file_id || doc?.file_id;
  if (!fileId) return { ok: false, code: 'NO_MEDIA' };

  const ext = doc?.file_name ? path.extname(doc.file_name) || '.bin' : '.jpg';
  const tempFile = path.join(os.tmpdir(), `telegravity-attach-${crypto.randomUUID()}${ext}`);

  const statusMsg = await bot.sendMessage(chatId, '📎 Dosya/görsel Antigravity\'ye yükleniyor...', threadOpts);
  try {
    const fileInfo = await bot.getFile(fileId);
    const url = `https://api.telegram.org/file/bot${config.token}/${fileInfo.file_path}`;
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`Telegram dosya indirme hatası (${res.status})`);
    fs.writeFileSync(tempFile, Buffer.from(await res.arrayBuffer()));

    const attachRes = await runWithPage(config, async (page) => {
      const uploaded = await attachFileToComposer(page, tempFile);
      if (uploaded?.ok) await new Promise((r) => setTimeout(r, 400));
      return uploaded;
    });

    if (!attachRes?.ok || attachRes?.error) {
      throw new Error(attachRes?.error || attachRes?.code || 'Dosya composer\'a eklenemedi.');
    }

    await bot.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
    const promptText = (msg.caption || '').trim() || (photo ? 'Eklediğim görseli incele.' : 'Eklediğim dosyayı incele.');
    return await runLifecycle(bot, { chatId, messageThreadId: msg.message_thread_id }, config, promptText);
  } catch (error) {
    await bot.editMessageText(`❌ Ek yüklenemedi: ${error.message}`, { chat_id: chatId, message_id: statusMsg.message_id }).catch(() => {});
    return { ok: false, code: 'ATTACH_FAILED', error: error.message };
  } finally {
    try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch {}
  }
}

module.exports = { attachFileToComposer, handleMediaMessage };
