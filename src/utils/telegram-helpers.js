const path = require('path');
const fs = require('fs');

// Long text cache for remaining text parts
const longTextCache = new Map();

async function sendScreenshot(bot, chatId, page, caption = '') {
  const tempPath = path.join(__dirname, '../../temp_screenshot.png');
  await page.screenshot({ path: tempPath, type: 'png' });
  await bot.sendPhoto(chatId, tempPath, { caption, parse_mode: 'Markdown' });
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

async function sendLongText(bot, chatId, text, options = {}) {
  const maxLength = options.maxLength || 2000;

  if (text.length <= maxLength) {
    return await bot.sendMessage(chatId, text, {
      parse_mode: 'Markdown',
      ...options
    });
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

  return await bot.sendMessage(chatId, `${firstPart}\n\n_(Metnin devamı var...)_`, {
    parse_mode: 'Markdown',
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
  clearCachedText
};
