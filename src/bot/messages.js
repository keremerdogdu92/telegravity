const { withPage } = require('../engine/cdp');
const { typeAndSend, wait } = require('../engine/actions');
const { sendLongText } = require('../utils/telegram-helpers');
const { readLastAgentResponse } = require('../engine/text-reader');
const { checkAndHandleApprovals } = require('../features/approvals');
const { handleVoiceMessage } = require('../features/voice');
const { getProjectForTopic } = require('../engine/topics');

async function handleUserMessage(bot, msg, config) {
  const chatId = msg.chat.id;

  // 1. Sesli Mesaj Yakalama (Faz 3)
  if (msg.voice) {
    await handleVoiceMessage(bot, msg, config);
    return;
  }

  const text = msg.text;
  if (!text) return;

  // 2. Telegram Forum Topic kontrolü (Faz 3 - Topic bazlı proje yönlendirme)
  let targetProject = null;
  if (msg.message_thread_id) {
    targetProject = getProjectForTopic(msg.message_thread_id);
  }

  const statusMsg = await bot.sendMessage(chatId, `⏳ *Masaüstüne iletiliyor${targetProject ? ` (${targetProject})` : ''}...*`, {
    parse_mode: 'Markdown',
    message_thread_id: msg.message_thread_id
  });

  let statusDeleted = false;

  const res = await withPage(config, async (page) => {
    // Eğer mesaj belirli bir Topic/Proje başlığından geldiyse önce o projeye tıkla
    if (targetProject) {
      await page.evaluate((pName) => {
        const sidebar = document.querySelector('aside') || document.body;
        const items = Array.from(sidebar.querySelectorAll('div, span, button'));
        const projHeader = items.find(el => (el.innerText || el.textContent || '').trim() === pName);
        if (projHeader) projHeader.click();
      }, targetProject);
      await wait(1000);
    }

    await typeAndSend(page, text);

    bot.editMessageText('⚡ *Antigravity masaüstünde yanıt üretiyor...*', {
      chat_id: chatId,
      message_id: statusMsg.message_id,
      parse_mode: 'Markdown'
    }).catch(() => {});

    await wait(3500);

    // 3. Metin olarak yanıtı oku (Ekran görüntüsü yerine metin odaklı)
    const agentRes = await readLastAgentResponse(page);
    await bot.deleteMessage(chatId, statusMsg.message_id).catch(() => {});
    statusDeleted = true;

    if (agentRes && agentRes.text) {
      await sendLongText(bot, chatId, agentRes.text, { message_thread_id: msg.message_thread_id });
    } else {
      await bot.sendMessage(chatId, '✅ *İşlem iletildi.*', {
        parse_mode: 'Markdown',
        message_thread_id: msg.message_thread_id
      });
    }

    // 4. Onay Butonları veya Seçim varsa kontrol et ve gönder
    await checkAndHandleApprovals(page, bot, chatId, config);
  });

  if (res.error) {
    if (statusDeleted) {
      // Mesaj zaten silinmişse yeni mesaj gönder
      bot.sendMessage(chatId, `❌ **Bağlantı Hatası:**\n\n${res.error}\n\nLütfen Antigravity masaüstü uygulamasını uzaktan kumanda modunda başlattığınızdan emin olun.`, {
        parse_mode: 'Markdown',
        message_thread_id: msg.message_thread_id
      });
    } else {
      // Mesaj hâlâ duruyorsa edit et
      bot.editMessageText(`❌ **Bağlantı Hatası:**\n\n${res.error}\n\nLütfen Antigravity masaüstü uygulamasını uzaktan kumanda modunda başlattığınızdan emin olun.`, {
        chat_id: chatId,
        message_id: statusMsg.message_id,
        parse_mode: 'Markdown'
      }).catch(() => {});
    }
  }
}

module.exports = {
  handleUserMessage
};
