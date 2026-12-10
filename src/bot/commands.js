const { listProjects, listTopicConversations, startNewConversation } = require('../features/projects');
const { takeScreenshot } = require('../features/screenshots');
const { showModelSelector } = require('../features/models');
const { showArtifactList } = require('../features/artifacts');
const { withPage } = require('../engine/cdp');
const { isAuthorized, isAllowedChat } = require('./middleware');
const { showAgents, showInbox } = require('../features/dashboard');
const { discoverNavigation } = require('../engine/navigation');
const { syncWorkspaceTopics } = require('../engine/topics');
const { showTopicDashboard } = require('../features/topic-dashboard');
const { stopExecution } = require('../engine/actions');
const { pausePrompts, resumePrompts, getControlState } = require('../engine/control-state');
const { handleUpdateCommand } = require('../features/updater');
const { showUsageStatus } = require('../features/usage');
const { extractAgentState } = require('../engine/state-extractor');
const { execFileSync } = require('child_process');

function registerCommands(bot, config) {
  bot.setMyCommands([
    { command: 'workspace', description: '🎛️ Bu topic kontrol paneli' },
    { command: 'projects', description: '📂 Projeler ve sohbetler' },
    { command: 'conversations', description: '💬 Bu topic icindeki sohbetler' },
    { command: 'topics', description: '🧵 Telegram topiclerini projelerle senkronla' },
    { command: 'new', description: '✨ Seçili projede yeni sohbet başlat' },
    { command: 'screen', description: '📸 Antigravity masaüstü anlık ekran görüntüsü' },
    { command: 'artifacts', description: '📄 Planlar ve artifactler' },
    { command: 'model', description: '🧠 AI Model Değiştir' },
    { command: 'usage', description: '📊 Model kotası ve Context doluluk durumu' },
    { command: 'terminal', description: '💻 Son terminal çıktılarını göster' },
    { command: 'diff', description: '🔍 Son git diff değişikliklerini göster' },
    { command: 'status', description: '⚡ Bağlantı ve otomatik onay durumu' },
    { command: 'update', description: '🔄 TeleGravity güncellemelerini kontrol et ve yükle' },
    { command: 'help', description: '❓ Kullanım rehberi ve komut açıklamaları' }
  ]).catch(err => console.error('Command menu error:', err));

  const canHandle = (msg) => Boolean(msg?.from && !msg.from.is_bot && isAllowedChat(msg.chat, config) && isAuthorized(msg.from.id, config));

  bot.onText(/\/start|\/help/, (msg) => {
    if (!canHandle(msg)) return;
    const chatId = msg.chat.id;
    const helpText =
      `🤖 **TeleGravity — Antigravity Telegram Köprüsü**\n\n` +
      `Bu bot, bilgisayarınızda açık duran **Antigravity Masaüstü Uygulamasını** doğrudan Telegram'dan yönetmenizi sağlar.\n\n` +
      `📂 **KOMUTLAR VE GÖREVLERİ:**\n\n` +
      `• \`/projects\` : **Projeleri ve Alt Sohbetleri Listeler.**\n` +
      `• \`/new\` : **Mevcut Projede Yeni Sohbet Başlatır.**\n` +
      `• \`/screen\` : **Anlık Ekran Görüntüsü Alır.**\n` +
      `• \`/artifacts\` : **Planlar ve Raporları Gösterir.**\n` +
      `• \`/model\` : **AI Modeli Değiştirir.**\n` +
      `• \`/terminal\` : **Son Terminal Çıktılarını Gösterir.**\n` +
      `• \`/diff\` : **Son Git Değişikliklerini Gösterir.**\n` +
      `• \`/status\` : **Bağlantı ve Onay Durumu.**\n\n` +
      `⚡ **NASIL TALİMAT VERİLİR?**\n` +
      `Hiçbir komut yazmadan **doğrudan mesaj yazarsanız**, bot isteğinizi masaüstünüze iletir!`;
    bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown', message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/workspace/, async (msg) => {
    if (!canHandle(msg)) return;
    await showTopicDashboard(bot, msg, config);
  });

  bot.onText(/\/agents/, async (msg) => {
    if (!canHandle(msg)) return;
    await showAgents(bot, msg.chat.id, config, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/inbox/, async (msg) => {
    if (!canHandle(msg)) return;
    await showInbox(bot, msg.chat.id, config, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/projects/, (msg) => {
    if (!canHandle(msg)) return;
    listProjects(bot, msg.chat.id, config, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/conversations/, async (msg) => {
    if (!canHandle(msg)) return;
    await listTopicConversations(bot, msg, config);
  });

  bot.onText(/\/new/, (msg) => {
    if (!canHandle(msg)) return;
    startNewConversation(bot, msg, config);
  });

  bot.onText(/\/topics/, async (msg) => {
    if (!canHandle(msg)) return;
    if (!config.telegramForumChatId) {
      await bot.sendMessage(msg.chat.id, 'TELEGRAM_FORUM_CHAT_ID is not configured.', { message_thread_id: msg.message_thread_id });
      return;
    }
    const navigation = await withPage(config, async (page) => discoverNavigation(page));
    if (navigation?.error) {
      await bot.sendMessage(msg.chat.id, 'Topic sync failed: ' + navigation.error, { message_thread_id: msg.message_thread_id });
      return;
    }
    await syncWorkspaceTopics(bot, config, navigation);
    await bot.sendMessage(msg.chat.id, 'Topics synced: ' + navigation.projects.length + ' project topic(s) + 1 Standalone topic.', { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/screen|\/Screen/, (msg) => {
    if (!canHandle(msg)) return;
    takeScreenshot(bot, msg.chat.id, config, undefined, { messageThreadId: msg.message_thread_id });
  });

  bot.onText(/\/artifacts|\/plan/, (msg) => {
    if (!canHandle(msg)) return;
    showArtifactList(bot, msg.chat.id);
  });

  bot.onText(/\/model/, (msg) => {
    if (!canHandle(msg)) return;
    showModelSelector(bot, msg.chat.id, config, { messageThreadId: msg.message_thread_id });
  });

  bot.onText(/\/usage|\/quota/, async (msg) => {
    if (!canHandle(msg)) return;
    await showUsageStatus(bot, msg.chat.id, config, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/terminal/, async (msg) => {
    if (!canHandle(msg)) return;
    const chatId = msg.chat.id;
    const res = await withPage(config, async (page) => {
      return await page.evaluate(() => {
        const termElem = document.querySelector('.xterm-rows') || document.querySelector('[class*="terminal"]');
        return termElem ? termElem.innerText : 'Terminal çıktısı okunamadı.';
      });
    });
    const { sendLongText } = require('../utils/telegram-helpers');
    await sendLongText(bot, chatId, `💻 **Son Terminal Çıktısı:**\n\n\`\`\`\n${res.error || res}\n\`\`\``, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/diff/, async (msg) => {
    if (!canHandle(msg)) return;
    const chatId = msg.chat.id;
    let diffOutput = '';
    try {
      const status = execFileSync('git', ['status', '-sb'], { encoding: 'utf8', timeout: 5000 }).trim();
      const stat = execFileSync('git', ['diff', '--stat'], { encoding: 'utf8', timeout: 5000 }).trim();
      diffOutput = [status, stat].filter(Boolean).join('\n\n');
    } catch {
      const res = await withPage(config, async (page) => {
        return await page.evaluate(() => {
          const diffElem = document.querySelector('[class*="diff"]') || document.querySelector('.monaco-editor');
          return diffElem ? diffElem.innerText : 'Diff görünümü bulunamadı.';
        });
      });
      diffOutput = res?.error || res || 'Diff görünümü bulunamadı.';
    }
    const { sendLongText } = require('../utils/telegram-helpers');
    await sendLongText(bot, chatId, `🔍 **Son Git Değişiklikleri:**\n\n\`\`\`\n${diffOutput || 'Değişiklik yok.'}\n\`\`\``, { message_thread_id: msg.message_thread_id });
  });


  bot.onText(/\/pause/, async (msg) => {
    if (!canHandle(msg)) return;
    pausePrompts();
    await bot.sendMessage(msg.chat.id, '⏸️ TeleGravity paused. New text/voice prompts are blocked; approvals and inbox actions remain available.', { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/resume/, async (msg) => {
    if (!canHandle(msg)) return;
    resumePrompts();
    await bot.sendMessage(msg.chat.id, '▶️ TeleGravity resumed. New prompts are accepted again.', { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/stop/, async (msg) => {
    if (!canHandle(msg)) return;
    const result = await withPage(config, async (page) => stopExecution(page));
    const ok = !result?.error && result?.ok === true;
    await bot.sendMessage(msg.chat.id, ok ? '🛑 Stop sent to the active Antigravity execution.' : 'ℹ️ No stoppable Antigravity execution is visible right now.', { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/update/, async (msg) => {
    if (!canHandle(msg)) return;
    await handleUpdateCommand(bot, msg.chat.id, config, { message_thread_id: msg.message_thread_id });
  });

  bot.onText(/\/status/, async (msg) => {
    if (!canHandle(msg)) return;
    const chatId = msg.chat.id;
    const res = await withPage(config, async (page) => extractAgentState(page));

    if (res?.error) {
      bot.sendMessage(chatId, `❌ **Durum: Bağlantı Yok**\n${res.error}`, { parse_mode: 'Markdown', message_thread_id: msg.message_thread_id });
    } else {
      const modelLine = res?.activeModel ? `\n🧠 **Model:** \`${res.activeModel}\`` : '';
      const ctxLine = Number.isFinite(res?.contextUsage?.percent) ? `\n📊 **Context:** %${res.contextUsage.percent} dolu` : '';
      bot.sendMessage(chatId, `✅ **Durum: Masaüstü Uygulamasına Bağlı**${modelLine}${ctxLine}\n⚡ **Otomatik Onay:** ${config.autoApprove ? 'AÇIK' : 'KAPALI (Butonlu)'}\n🔄 **Otomatik Güncelleme:** ${config.autoUpdate ? 'AÇIK' : 'MANUEL (/update)'}`, { parse_mode: 'Markdown', message_thread_id: msg.message_thread_id });
    }
  });
}

module.exports = {
  registerCommands
};
