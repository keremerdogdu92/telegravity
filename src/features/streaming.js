const { withPage } = require('../engine/cdp');
const { splitMessage } = require('../utils/telegram-helpers');

async function streamResponse(bot, chatId, config, initialMessageId) {
  let lastText = '';
  let isComplete = false;
  let unchangedCount = 0;
  const MAX_UNCHANGED = 8; // 8 kontrol (~12 sn) boyunca değişmezse durdur

  const interval = setInterval(async () => {
    try {
      const res = await withPage(config, async (page) => {
        return await page.evaluate(() => {
          // Antigravity chat panelindeki son agent mesajını oku
          const selectors = [
            '[class*="message"][class*="assistant"]',
            '[class*="response"]',
            '[class*="agent-message"]',
            '.chat-message:last-child',
            'main div:last-child'
          ];

          for (const sel of selectors) {
            const elems = document.querySelectorAll(sel);
            if (elems.length > 0) {
              const last = elems[elems.length - 1];
              const txt = (last.innerText || last.textContent || '').trim();
              if (txt.length > 0) return txt;
            }
          }
          return '';
        });
      });

      if (!res || res.error) return;

      const currentText = res;

      if (currentText === lastText) {
        unchangedCount++;
        if (unchangedCount >= MAX_UNCHANGED) {
          clearInterval(interval);
          isComplete = true;

          if (currentText.length > 0) {
            const chunks = splitMessage(currentText, 3800);
            await bot.editMessageText(`✅ **Tamamlandı:**\n\n${chunks[0]}`, {
              chat_id: chatId,
              message_id: initialMessageId,
              parse_mode: 'Markdown'
            }).catch(() => {});

            for (let i = 1; i < chunks.length; i++) {
              await bot.sendMessage(chatId, chunks[i]);
            }
          }
        }
      } else {
        unchangedCount = 0;
        lastText = currentText;

        const displayText = currentText.length > 3800
          ? '...\n\n' + currentText.slice(-3800)
          : currentText;

        await bot.editMessageText(`⏳ **Antigravity yanıt üretiyor...**\n\n${displayText}`, {
          chat_id: chatId,
          message_id: initialMessageId,
          parse_mode: 'Markdown'
        }).catch(() => {}); // Message not modified hatası olursa sessizce yut
      }
    } catch (e) {
      // Geçici hataları yoksay
    }
  }, 1500);

  // Safety Timeout: 2 dakika sonra durdur
  setTimeout(() => {
    if (!isComplete) {
      clearInterval(interval);
    }
  }, 120000);
}

module.exports = {
  streamResponse
};
