const path = require('path');
const fs = require('fs');

// Kept for backward compatibility with any old cached buttons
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

function updateFenceState(chunk, activeFence) {
  let fence = activeFence;
  for (const line of chunk.split('\n')) {
    const match = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (!match) continue;
    const marker = match[1];
    const info = (match[2] || '').trim();
    if (!fence) {
      fence = { marker, lang: info };
    } else if (marker[0] === fence.marker[0] && marker.length >= fence.marker.length && !info) {
      fence = null;
    }
  }
  return fence;
}

function findSplitIndex(text, limit) {
  const minSplit = Math.floor(limit * 0.45);
  const paraIdx = text.lastIndexOf('\n\n', limit);
  if (paraIdx >= minSplit) return { index: paraIdx, consume: 2 };

  const lineIdx = text.lastIndexOf('\n', limit);
  if (lineIdx >= minSplit) return { index: lineIdx, consume: 1 };

  const spaceIdx = text.lastIndexOf(' ', limit);
  if (spaceIdx >= minSplit) return { index: spaceIdx, consume: 1 };

  let hard = limit;
  // Avoid splitting a UTF-16 surrogate pair
  if (hard > 0 && hard < text.length) {
    const code = text.charCodeAt(hard - 1);
    if (code >= 0xd800 && code <= 0xdbff) hard -= 1;
  }
  return { index: hard, consume: 0 };
}

function splitMessage(text, maxLength = 3800) {
  const source = String(text || '');
  if (source.length <= maxLength) return [source];

  const chunks = [];
  let remaining = source;
  let activeFence = null;

  while (remaining.length > 0) {
    const prefix = activeFence ? `${activeFence.marker}${activeFence.lang}\n` : '';
    const candidate = prefix + remaining;
    if (candidate.length <= maxLength) {
      chunks.push(candidate);
      break;
    }

    // Reserve enough room for a closing fence if we split inside a code block
    const reserve = 12;
    const budget = Math.max(100, maxLength - prefix.length - reserve);
    const { index, consume } = findSplitIndex(remaining, budget);
    const rawSlice = remaining.slice(0, index);
    remaining = remaining.slice(index + consume);

    const fenceAfter = updateFenceState(rawSlice, activeFence);
    let chunk = prefix + rawSlice;
    if (fenceAfter) {
      chunk = `${chunk}\n${fenceAfter.marker}`;
    }
    chunks.push(chunk);
    activeFence = fenceAfter;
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
  const {
    maxLength = 3800,
    showProceed = false,
    chunkDelayMs = 100,
    reply_markup: existingMarkup,
    ...telegramOptions
  } = options;

  const chunks = splitMessage(text, maxLength);
  let lastResult = null;

  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const chunkOpts = { ...telegramOptions };
    if (isLast) {
      if (showProceed) {
        chunkOpts.reply_markup = {
          inline_keyboard: [[{ text: '▶️ Devam Et (Proceed)', callback_data: 'art_proceed' }]]
        };
      } else if (existingMarkup) {
        chunkOpts.reply_markup = existingMarkup;
      }
    }
    lastResult = await sendTextWithMarkdownFallback(bot, chatId, chunks[i], chunkOpts);
    if (!isLast && chunkDelayMs > 0) {
      await new Promise((r) => setTimeout(r, chunkDelayMs));
    }
  }

  return lastResult;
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
