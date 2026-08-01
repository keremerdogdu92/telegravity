const { listProjects, startNewConversation } = require('../features/projects');
const { takeScreenshot } = require('../features/screenshots');
const { showModelSelector } = require('../features/models');
const { showArtifactList } = require('../features/artifacts');
const { withPage } = require('../engine/cdp');

function registerCommands(bot, config) {
  bot.setMyCommands([
    { command: 'projects', description: '📂 Projeler (Fisora, Medikal vb.) ve alt sohbetler' },
    { command: 'new', description: '✨ Seçili projede yeni sohbet başlat' },
    { command: 'screen', description: '📸 Antigravity masaüstü anlık ekran görüntüsü' },
    { command: 'artifacts', description: '📄 Planlar ve artifactler' },
    { command: 'model', description: '🧠 AI Model Değiştir (Flash / Pro / Next)' },
    { command: 'status', description: '⚡ Bağlantı ve otomatik onay durumu' },
    { command: 'help', description: '❓ Kullanım rehberi ve komut açıklamaları' }
  ]).catch(err => console.error('Command menu error:', err));

  bot.onText(/\/start|\/help/, (msg) => {
    const chatId = msg.chat.id;
    const helpText =
      `🤖 **TeleGravity — Antigravity Telegram Köprüsü**\n\n` +
      `Bu bot, bilgisayarınızda açık duran **Antigravity Masaüstü Uygulamasını** doğrudan Telegram'dan yönetmenizi sağlar.\n\n` +
      `📂 **KOMUTLAR VE GÖREVLERİ:**\n\n` +
      `• \`/projects\` : **Projeleri ve Alt Sohbetleri Listeler.**\n` +
      `• \`/new\` : **Mevcut Projede Yeni Sohbet Başlatır.**\n` +
      `• \`/screen\` : **Anlık Ekran Görüntüsü Alır.**\n` +
      `• \`/artifacts\` : **Planlar ve Raporları Gösterir (Proceed Butonlu).**\n` +
      `• \`/model\` : **AI Modeli Değiştirir (Flash/Pro/Next).**\n` +
      `• \`/status\` : **Bağlantı ve Onay Durumu.**\n\n` +
      `⚡ **NASIL TALİMAT VERİLİR?**\n` +
      `Hiçbir komut yazmadan **doğrudan mesaj yazarsanız**, bot isteğinizi masaüstünüze iletir, çalıştırır ve ekran çıktısını döner!`;
    bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
  });

  bot.onText(/\/projects/, (msg) => {
    listProjects(bot, msg.chat.id, config);
  });

  bot.onText(/\/new/, (msg) => {
    startNewConversation(bot, msg.chat.id, config);
  });

  bot.onText(/\/screen|\/Screen/, (msg) => {
    takeScreenshot(bot, msg.chat.id, config);
  });

  bot.onText(/\/artifacts|\/plan/, (msg) => {
    showArtifactList(bot, msg.chat.id);
  });

  bot.onText(/\/model/, (msg) => {
    showModelSelector(bot, msg.chat.id, config);
  });

  bot.onText(/\/status/, async (msg) => {
    const chatId = msg.chat.id;
    const res = await withPage(config, async (page) => {
      return true;
    });

    if (res.error) {
      bot.sendMessage(chatId, `❌ **Durum: Bağlantı Yok**\n${res.error}`, { parse_mode: 'Markdown' });
    } else {
      bot.sendMessage(chatId, `✅ **Durum: Masaüstü Uygulamasına Bağlı**\n⚡ **Otomatik Onay:** ${config.autoApprove ? 'AÇIK' : 'KAPALI (Butonlu)'}`, { parse_mode: 'Markdown' });
    }
  });
}

module.exports = {
  registerCommands
};
