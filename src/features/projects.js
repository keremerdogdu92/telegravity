const { withPage } = require('../engine/cdp');
const { getHierarchicalProjectsAndThreads } = require('../engine/scrapers');
const { sendScreenshot } = require('../utils/telegram-helpers');
const { wait } = require('../engine/actions');

async function listProjects(bot, chatId, config) {
  const res = await withPage(config, async (page) => {
    return await getHierarchicalProjectsAndThreads(page);
  });

  if (res.error) {
    bot.sendMessage(chatId, `❌ **Bağlantı Yok:** ${res.error}`, { parse_mode: 'Markdown' });
    return;
  }

  const projects = res;
  const keyboard = projects.map((p, idx) => [{
    text: `📁 ${p.name} (${p.threads.length} sohbet)`,
    callback_data: `open_proj_${idx}`
  }]);

  bot.sendMessage(chatId, '📂 **Masaüstündeki Projeleriniz:**\nAltındaki konuşmaları görmek veya yeni sohbet açmak istediğiniz projeye tıklayın:', {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: keyboard }
  });
}

async function handleProjectCallback(bot, query, config) {
  const chatId = query.message.chat.id;
  const data = query.data;

  if (data.startsWith('open_proj_')) {
    const projIndex = parseInt(data.replace('open_proj_', ''), 10);
    const res = await withPage(config, async (page) => {
      const projects = await getHierarchicalProjectsAndThreads(page);
      const selectedProj = projects[projIndex] || projects[0];

      const keyboard = [];
      keyboard.push([{
        text: `➕ ${selectedProj.name} Projesinde Yeni Sohbet Aç`,
        callback_data: `new_chat_in_${selectedProj.name}`
      }]);

      if (selectedProj && selectedProj.threads.length > 0) {
        selectedProj.threads.forEach((t) => {
          keyboard.push([{
            text: `💬 ${t.title}`,
            callback_data: `click_thread_${t.title.substring(0, 15)}`
          }]);
        });
      }

      keyboard.push([{ text: '⬅️ Projelere Geri Dön', callback_data: 'back_to_projects' }]);
      return { selectedProj, keyboard };
    });

    if (res.error) {
      bot.answerCallbackQuery(query.id, { text: 'Masaüstü bağlantısı yok.' });
      return;
    }

    bot.answerCallbackQuery(query.id, { text: `${res.selectedProj.name} seçildi.` });
    bot.editMessageText(`📁 **Seçili Proje:** \`${res.selectedProj.name}\`\n\nLütfen bir sohbet seçin veya bu projede yeni sohbet başlatın:`, {
      chat_id: chatId,
      message_id: query.message.message_id,
      parse_mode: 'Markdown',
      reply_markup: { inline_keyboard: res.keyboard }
    });
    return;
  }

  if (data.startsWith('new_chat_in_')) {
    const targetProjName = data.replace('new_chat_in_', '');
    const res = await withPage(config, async (page) => {
      await page.evaluate((pName) => {
        const sidebar = document.querySelector('aside') || document.body;
        const items = Array.from(sidebar.querySelectorAll('div, span, button'));
        const projHeader = items.find(el => (el.innerText || el.textContent || '').trim() === pName);
        if (projHeader) projHeader.click();
      }, targetProjName);

      await wait(1000);

      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button, div, a'));
        const newBtn = btns.find(b => {
          const txt = (b.innerText || b.textContent || '').toLowerCase();
          return txt.includes('new conversation') || txt.includes('+ new conversation');
        });
        if (newBtn) newBtn.click();
      });

      await wait(1500);
      await sendScreenshot(bot, chatId, page, `✨ **\`${targetProjName}\` projesinde yeni sohbet başlatıldı!**`);
    });

    if (!res.error) {
      bot.answerCallbackQuery(query.id, { text: `${targetProjName} projesinde yeni sohbet açıldı ✨` });
    }
    return;
  }

  if (data === 'back_to_projects') {
    await listProjects(bot, chatId, config);
    bot.answerCallbackQuery(query.id);
    return;
  }

  if (data.startsWith('click_thread_')) {
    const titleSnippet = data.replace('click_thread_', '');
    const res = await withPage(config, async (page) => {
      await page.evaluate((targetTitle) => {
        const sidebar = document.querySelector('aside') || document.body;
        const items = Array.from(sidebar.querySelectorAll('div, span, li, button'));
        const targetEl = items.find(el => {
          const txt = (el.innerText || el.textContent || '').trim();
          return txt.includes(targetTitle);
        });
        if (targetEl) targetEl.click();
      }, titleSnippet);

      await wait(2000);
      await sendScreenshot(bot, chatId, page, `💬 **Sohbete Geçildi:** \`${titleSnippet}...\``);
    });

    if (!res.error) {
      bot.answerCallbackQuery(query.id, { text: 'Sohbete geçildi ✅' });
    }
    return;
  }
}

async function startNewConversation(bot, chatId, config) {
  const res = await withPage(config, async (page) => {
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, div, a'));
      const newBtn = btns.find(b => {
        const txt = (b.innerText || b.textContent || '').toLowerCase();
        return txt.includes('new conversation') || txt.includes('+ new conversation');
      });
      if (newBtn) newBtn.click();
    });

    await wait(1500);
    await sendScreenshot(bot, chatId, page, '✨ **Yeni sohbet başlatıldı!**');
  });

  if (res.error) {
    bot.sendMessage(chatId, `❌ **Hata:** ${res.error}`);
  }
}

module.exports = {
  listProjects,
  handleProjectCallback,
  startNewConversation
};
