// scripts/doctor.js
// Sanitized end-to-end compatibility report. Never prints credential values.

const path = require('path');
const net = require('net');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const RawTelegramBot = require('node-telegram-bot-api');
const TelegramBot = RawTelegramBot.default || RawTelegramBot.TelegramBot || RawTelegramBot;
const { defaultSessionManager } = require('../src/engine/session-manager');
const { detectCapabilities } = require('../src/engine/capabilities');
const { topicMap, getStandaloneTopic } = require('../src/engine/topics');

function yes(value) { return value ? 'OK' : 'NO'; }
function portOpen(host, port, timeout = 700) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: Number(port) });
    const done = (value) => { socket.destroy(); resolve(value); };
    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function telegramHealth() {
  if (!process.env.TELEGRAM_BOT_TOKEN) return { configured: false, bot: false, forum: false };
  const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: false });
  try {
    const me = await bot.getMe();
    let forum = null;
    if (process.env.TELEGRAM_FORUM_CHAT_ID) {
      const chat = await bot.getChat(process.env.TELEGRAM_FORUM_CHAT_ID);
      forum = Boolean(chat?.is_forum);
    }
    return { configured: true, bot: Boolean(me?.id), forum };
  } catch (error) {
    return { configured: true, bot: false, forum: false, error: error.message };
  }
}
async function main() {
  const config = { cdpHost: process.env.CDP_HOST || '127.0.0.1', cdpPort: process.env.CDP_PORT || '9333' };
  console.log('TeleGravity Doctor v2');
  console.log(`Node: ${process.version}`);
  console.log(`Platform: ${process.platform} ${process.arch}`);
  console.log(`Allowed user configured: ${yes(process.env.ALLOWED_USER_ID)}`);
  console.log(`Gemini voice key configured: ${yes(process.env.GEMINI_API_KEY)}`);
  console.log(`OpenAI voice key configured: ${yes(process.env.OPENAI_API_KEY)}`);

  const telegram = await telegramHealth();
  console.log(`Telegram token configured: ${yes(telegram.configured)}`);
  console.log(`Telegram bot API: ${yes(telegram.bot)}`);
  console.log(`Telegram forum configured: ${yes(process.env.TELEGRAM_FORUM_CHAT_ID)}`);
  if (process.env.TELEGRAM_FORUM_CHAT_ID) console.log(`Telegram forum chat: ${yes(telegram.forum)}`);

  console.log(`CDP endpoint: ${config.cdpHost}:${config.cdpPort}`);
  const reachable = await portOpen(config.cdpHost, config.cdpPort);
  console.log(`CDP reachable: ${yes(reachable)}`);
  if (!reachable) { process.exitCode = 1; return; }

  const health = await defaultSessionManager.health(config);
  console.log(`Antigravity renderer: ${yes(health.ok)}`);
  if (!health.ok) { console.log(`Reason: ${health.error}`); process.exitCode = 1; return; }
  console.log(`Renderer title: ${health.title || '(untitled)'}`);

  const page = await defaultSessionManager.getPage(config);
  const caps = await detectCapabilities(page);
  const report = [
    ['Composer', caps.composer], ['Send control', caps.sendControl], ['Response reader', caps.responseReader],
    ['Conversation view', caps.conversationView], ['Project section', caps.projectSection], ['Visible project rows', caps.projectRows > 0],
    ['Conversation IDs', caps.conversationIds > 0], ['Thinking/activity UI', caps.liveActivity || caps.thoughtUi],
    ['Question UI visible', caps.questionUi], ['Approval UI visible', caps.approvalUi],
    ['Tool UI visible', caps.toolUi], ['Terminal UI visible', caps.terminalUi], ['File edit UI visible', caps.fileEditUi]
  ];
  for (const [label, value] of report) console.log(`${label}: ${yes(value)}`);
  console.log(`Topic mappings: ${topicMap.size}`);
  console.log(`Standalone mapping: ${yes(getStandaloneTopic())}`);
  await defaultSessionManager.reset();
}

main().catch((error) => { console.error(`Doctor failed: ${error.message}`); process.exitCode = 1; });