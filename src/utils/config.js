const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

function loadConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const allowedUserId = process.env.ALLOWED_USER_ID;
  if (!token || token === 'BURAYA_TOKEN_GELECEK') throw new Error('TELEGRAM_BOT_TOKEN is not configured in .env');
  if (!allowedUserId || allowedUserId === 'BURAYA_USER_ID_GELECEK') throw new Error('ALLOWED_USER_ID is not configured in .env');
  return {
    token,
    allowedUserId: allowedUserId.toString(),
    autoApprove: process.env.AUTO_APPROVE === 'true',
    autoUpdate: process.env.AUTO_UPDATE !== 'false',
    cdpPort: process.env.CDP_PORT || '9333',
    cdpHost: process.env.CDP_HOST || '127.0.0.1',
    lang: process.env.LANG || 'tr',
    geminiApiKey: process.env.GEMINI_API_KEY || null,
    geminiVoiceModel: process.env.GEMINI_VOICE_MODEL || 'gemini-3.5-flash-lite',
    whisperApiKey: process.env.OPENAI_API_KEY || null,
    telegramForumChatId: process.env.TELEGRAM_FORUM_CHAT_ID || null
  };
}

module.exports = { loadConfig };
