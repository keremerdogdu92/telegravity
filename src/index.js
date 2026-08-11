const { loadConfig } = require('./utils/config');
const { createBot } = require('./bot/telegram');
const { registerCommands } = require('./bot/commands');
const { registerCallbacks } = require('./bot/callbacks');
const { handleUserMessage } = require('./bot/messages');
const { isAuthorized } = require('./bot/middleware');
const log = require('./utils/logger');
const { withPage } = require('./engine/cdp');
const { discoverNavigation } = require('./engine/navigation');
const { syncWorkspaceTopics } = require('./engine/topics');

const config = loadConfig();
const bot = createBot(config);

log.info('🚀 TeleGravity Başlatılıyor...');
log.info(`👤 Yetkili Telegram Kullanıcı ID: ${config.allowedUserId}`);
log.info(`⚡ Otomatik Onay Modu: ${config.autoApprove ? 'AÇIK' : 'KAPALI (Butonlu İzin)'}`);

// Komutları ve Callback'leri kaydet
registerCommands(bot, config);
registerCallbacks(bot, config);

async function syncTopicsOnStartup() {
  if (!config.telegramForumChatId) return;
  try {
    const navigation = await withPage(config, async (page) => discoverNavigation(page));
    if (navigation?.error) throw new Error(navigation.error);
    await syncWorkspaceTopics(bot, config, navigation);
    log.info('Telegram topics synced: ' + navigation.projects.length + ' project topic(s) + Standalone');
  } catch (err) {
    log.warn('Telegram topic sync skipped: ' + err.message);
  }
}

syncTopicsOnStartup();

// Mesaj dinleyici
bot.on('message', async (msg) => {
  if (!isAuthorized(msg.from.id, config)) {
    bot.sendMessage(msg.chat.id, '⛔ Yetkisiz erişim.');
    return;
  }

  // Komutları mesaj işleyiciden muaf tut
  if (msg.text && msg.text.startsWith('/')) return;

  await handleUserMessage(bot, msg, config);
});

// Graceful shutdown
process.on('SIGINT', () => {
  log.info('TeleGravity kapatılıyor...');
  bot.stopPolling();
  process.exit(0);
});
