const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { withPage } = require('../engine/cdp');
const { typeAndSend, wait } = require('../engine/actions');
const { sendScreenshot } = require('../utils/telegram-helpers');

async function handleVoiceMessage(bot, msg, config) {
  const chatId = msg.chat.id;

  if (!config.whisperApiKey) {
    bot.sendMessage(chatId, '⚠️ **Sesli komut kullanabilmek için .env dosyanıza `OPENAI_API_KEY` eklemelisiniz.**', { parse_mode: 'Markdown' });
    return;
  }

  const statusMsg = await bot.sendMessage(chatId, '🎙️ *Sesli komut indiriliyor ve işleniyor...*', { parse_mode: 'Markdown' });

  const tempOga = path.join(__dirname, '../../temp_voice.oga');
  const tempWav = path.join(__dirname, '../../temp_voice.wav');

  try {
    // 1. Telegram'dan ses dosyasını indir
    const fileId = msg.voice.file_id;
    const fileInfo = await bot.getFile(fileId);
    const downloadUrl = `https://api.telegram.org/file/bot${config.token}/${fileInfo.file_path}`;

    const response = await fetch(downloadUrl);
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(tempOga, buffer);

    // 2. ffmpeg ile .oga -> .wav dönüştür
    execSync(`ffmpeg -i "${tempOga}" -ar 16000 -ac 1 "${tempWav}" -y`, { stdio: 'pipe' });

    // 3. OpenAI Whisper API ile transkripsiyon al
    const fileData = fs.readFileSync(tempWav);
    const blob = new Blob([fileData], { type: 'audio/wav' });

    const formData = new FormData();
    formData.append('file', blob, 'voice.wav');
    formData.append('model', 'whisper-1');
    formData.append('language', config.lang === 'tr' ? 'tr' : 'en');

    bot.editMessageText('🎙️ *Ses metne dönüştürülüyor (Whisper STT)...*', {
      chat_id: chatId,
      message_id: statusMsg.message_id,
      parse_mode: 'Markdown'
    });

    const whisperRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.whisperApiKey}`
      },
      body: formData
    });

    if (!whisperRes.ok) {
      const errText = await whisperRes.text();
      throw new Error(`Whisper API Hatası: ${whisperRes.statusText} (${errText})`);
    }

    const transcription = await whisperRes.json();
    const text = transcription.text;

    if (!text || text.trim().length === 0) {
      bot.editMessageText('❌ Ses anlaşılamadı. Lütfen tekrar deneyin.', {
        chat_id: chatId,
        message_id: statusMsg.message_id
      });
      return;
    }

    bot.editMessageText(`🎙️ **Algılanan:** \`${text}\`\n\n⚡ *Masaüstüne iletiliyor...*`, {
      chat_id: chatId,
      message_id: statusMsg.message_id,
      parse_mode: 'Markdown'
    });

    // 4. Antigravity'ye gönder
    const res = await withPage(config, async (page) => {
      await typeAndSend(page, text);
      await wait(3000);
      await sendScreenshot(bot, chatId, page, `🎙️ **Sesli Komut İşlendi:** \`${text}\``);
      await bot.deleteMessage(chatId, statusMsg.message_id);
    });

    if (res.error) {
      bot.editMessageText(`❌ **Bağlantı Hatası:** ${res.error}`, {
        chat_id: chatId,
        message_id: statusMsg.message_id
      });
    }

  } catch (err) {
    bot.editMessageText(`❌ **Sesli Komut Hatası:** ${err.message}`, {
      chat_id: chatId,
      message_id: statusMsg.message_id
    });
  } finally {
    // Temizlik
    try { if (fs.existsSync(tempOga)) fs.unlinkSync(tempOga); } catch (e) {}
    try { if (fs.existsSync(tempWav)) fs.unlinkSync(tempWav); } catch (e) {}
  }
}

module.exports = {
  handleVoiceMessage
};
