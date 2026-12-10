const path = require('path');
const fs = require('fs');

// Long text cache for remaining text parts
const longTextCache = new Map();

async function sendScreenshot(bot, chatId, page, caption = '', options = {}) {
  const tempPath = path.join(__dirname, '../../temp_screenshot.png');
  await page.screenshot({ path: tempPath, type: 'png' });
  const payload = { caption, parse_mode: 'Markdown' };
  if (options.message_thread_id !== undefined) payload.message_thread_id = options.message_thread_id;
  await bot.sendPhoto(chatId, tempPath, payload);
  try {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  } catch (e) {}
}

function splitMessage(text, maxLength = 4096) {
  if (text.length <= maxLength) return [text];
  const chunks = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }
    let splitIdx = remaining.lastIndexOf('\n', maxLength);
    if (splitIdx === -1 || splitIdx < maxLength / 2) {
      splitIdx = maxLength;
    }
    chunks.push(remaining.substring(0, splitIdx));
    remaining = remaining.substring(splitIdx).trimStart();
  }
  return chunks;
}

function isMarkdownParseError(error) {
  const message = String(error?.message || error || '').toLowerCase();
  return message.includes('parse entities') || message.includes("can't find end") || message.includes('markdown');
}

async function sendTextWithMarkdownFallback(bot, chatId, text, options = {}) {
  const payload = { parse_mode: 'Markdown', ...options };
  try {
    return await bot.sendMessage(chatId, text, payload);
  } catch (error) {
    if (!isMarkdownParseError(error)) throw error;
    const plain = { ...options };
    delete plain.parse_mode;
    return bot.sendMessage(chatId, text, plain);
  }
}

async function sendLongText(bot, chatId, text, options = {}) {
  const maxLength = options.maxLength || 2000;

  if (text.length <= maxLength) {
    return sendTextWithMarkdownFallback(bot, chatId, text, options);
  }

  const firstPart = text.substring(0, maxLength);
  const remainingText = text.substring(maxLength);
  const cacheId = `more_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  longTextCache.set(cacheId, remainingText);

  const keyboard = [[{
    text: '📄 Kalanını Gör',
    callback_data: `show_${cacheId}`
  }]];

  if (options.showProceed) {
    keyboard.push([{
      text: '▶️ Devam Et (Proceed)',
      callback_data: 'art_proceed'
    }]);
  }

  return sendTextWithMarkdownFallback(bot, chatId, `${firstPart}\n\n_(Metnin devamı var...)_`, {
    reply_markup: { inline_keyboard: keyboard },
    ...options
  });
}

function getCachedText(cacheId) {
  return longTextCache.get(cacheId);
}

function clearCachedText(cacheId) {
  longTextCache.delete(cacheId);
}

module.exports = {
  sendScreenshot,
  splitMessage,
  sendLongText,
  getCachedText,
  clearCachedText,
  sendTextWithMarkdownFallback,
  isMarkdownParseError
};
