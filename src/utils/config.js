const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

function loadConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const allowedUserId = process.env.ALLOWED_USER_ID;

  if (!token || token === 'BURAYA_TOKEN_GELECEK') {
    throw new Error('TELEGRAM_BOT_TOKEN .env dosyasında tanımlı değil!');
  }

  if (!allowedUserId || allowedUserId === 'BURAYA_USER_ID_GELECEK') {
    throw new Error('ALLOWED_USER_ID .env dosyasında tanımlı değil!');
  }

  return {
    token,
    allowedUserId: allowedUserId.toString(),
    autoApprove: process.env.AUTO_APPROVE === 'true',
    cdpPort: process.env.CDP_PORT || '9222',
    cdpHost: process.env.CDP_HOST || 'localhost',
    lang: process.env.LANG || 'tr',
    whisperApiKey: process.env.OPENAI_API_KEY || null
  };
}

module.exports = { loadConfig };
