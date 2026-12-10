require('dns').setDefaultResultOrder('ipv4first');
const { loadConfig } = require('./utils/config');
const { createBot } = require('./bot/telegram');
const { registerCommands } = require('./bot/commands');
const { registerCallbacks } = require('./bot/callbacks');
const { handleUserMessage } = require('./bot/messages');
const { isAuthorized, isAllowedChat } = require('./bot/middleware');
const log = require('./utils/logger');
const { withPage } = require('./engine/cdp');
const { discoverNavigation } = require('./engine/navigation');
const { syncWorkspaceTopics } = require('./engine/topics');
const { startUpdateMonitor } = require('./features/updater');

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
startUpdateMonitor(bot, config);

// Mesaj dinleyici
bot.on('message', async (msg) => {
  const isServiceMessage = Boolean(msg.forum_topic_created || msg.forum_topic_closed || msg.forum_topic_reopened || msg.forum_topic_edited || msg.general_forum_topic_hidden || msg.general_forum_topic_unhidden || msg.new_chat_members || msg.left_chat_member || msg.pinned_message || msg.new_chat_title || msg.new_chat_photo || msg.delete_chat_photo || msg.group_chat_created || msg.supergroup_chat_created);
  if (isServiceMessage || !msg.from || msg.from.is_bot) return;
  if (!isAllowedChat(msg.chat, config)) return;
  if (!isAuthorized(msg.from.id, config)) {
    bot.sendMessage(msg.chat.id, '⛔ Yetkisiz erişim.', { message_thread_id: msg.message_thread_id });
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
