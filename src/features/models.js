// src/features/models.js
// Discovers and switches Antigravity models dynamically via the model-selector dropdown, with legacy keyword fallback.

const { withPage } = require('../engine/cdp');
const selectors = require('../engine/selectors');

const MODEL_ROW_SELECTOR = '[data-testid="model-selector-effort-group-row"], [data-testid="model-selector-orchestrator"]';
const LEGACY_MODELS = [
  { text: '⚡ Gemini Flash', callback_data: 'model_flash' },
  { text: '🧠 Gemini Pro', callback_data: 'model_pro' },
  { text: '🚀 Gemini Next', callback_data: 'model_next' }
];
const cachedModelLists = new Map();

function cleanModelLabel(label) {
  return (label || '').replace(/\s+New$/i, '').replace(/\s+/g, ' ').trim();
}

async function showModelSelector(bot, chatId, config, deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const info = await runWithPage(config, async (page) => {
    const activeModel = await page.evaluate((modelSel, btnSel) => {
      const directBtn = document.querySelector(modelSel);
      if (directBtn) return (directBtn.innerText || directBtn.textContent || '').trim() || 'Bilinmiyor';
      const allBtns = Array.from(document.querySelectorAll(btnSel));
      const modelBtn = allBtns.find(b => {
        const txt = (b.innerText || b.textContent || '').toLowerCase();
        return txt.includes('flash') || txt.includes('pro') || txt.includes('next') || txt.includes('gemini');
      });
      return modelBtn ? (modelBtn.innerText || modelBtn.textContent || '').trim() : 'Bilinmiyor';
    }, selectors.MODEL_SELECTOR, selectors.ALL_BUTTONS);

    const opened = await page.evaluate((modelSel) => {
      const btn = document.querySelector(modelSel);
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    }, selectors.MODEL_SELECTOR);

    let options = [];
    if (opened) {
      await new Promise((r) => setTimeout(r, 300));
      options = await page.evaluate((rowSel) => {
        const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
        return Array.from(document.querySelectorAll(rowSel))
          .filter((el) => el.offsetParent !== null)
          .map((el) => clean(el.innerText || el.textContent))
          .filter(Boolean);
      }, MODEL_ROW_SELECTOR);
      await page.keyboard.press('Escape').catch(() => {});
    }

    return { activeModel, options };
  });

  const activeModel = info?.error ? 'Bilinmiyor' : (info?.activeModel || 'Bilinmiyor');
  const rawOptions = Array.isArray(info?.options) ? info.options.map(cleanModelLabel).filter(Boolean) : [];
  const options = [...new Set(rawOptions)];

  let buttons;
  if (options.length > 0) {
    cachedModelLists.set(String(chatId), options);
    buttons = options.map((name, idx) => {
      const isActive = activeModel !== 'Bilinmiyor' && name.toLowerCase() === activeModel.toLowerCase();
      return [{ text: `${isActive ? '✅ ' : '🧠 '}${name}`, callback_data: `model_idx_${idx}` }];
    });
  } else {
    buttons = LEGACY_MODELS.map((m) => [m]);
  }

  const msgOpts = {
    parse_mode: 'Markdown',
    reply_markup: { inline_keyboard: buttons }
  };
  if (deps.messageThreadId !== undefined) msgOpts.message_thread_id = deps.messageThreadId;
  await bot.sendMessage(chatId, `🧠 **Aktif Model:** \`${activeModel}\`\n\nYeni model seçin:`, msgOpts);
  return { activeModel, options };
}

async function changeModel(bot, query, config, targetModelKey, deps = {}) {
  const runWithPage = deps.withPage || withPage;
  const chatId = query.message.chat.id;
  const isIndexSelection = typeof targetModelKey === 'string' && targetModelKey.startsWith('idx_');
  const targetIndex = isIndexSelection ? Number(targetModelKey.slice(4)) : null;
  const cachedName = isIndexSelection ? (cachedModelLists.get(String(chatId)) || [])[targetIndex] : null;
  const modelNameMap = { flash: 'Flash', pro: 'Pro', next: 'Next' };
  const modelKeyword = cachedName || modelNameMap[targetModelKey] || targetModelKey;

  const res = await runWithPage(config, async (page) => {
    await page.evaluate((modelSel, btnSel) => {
      const directBtn = document.querySelector(modelSel);
      if (directBtn) {
        directBtn.click();
        return;
      }
      const allBtns = Array.from(document.querySelectorAll(btnSel));
      const modelBtn = allBtns.find(b => {
        const txt = (b.innerText || b.textContent || '').toLowerCase();
        return txt.includes('flash') || txt.includes('pro') || txt.includes('next') || txt.includes('gemini');
      });
      if (modelBtn) modelBtn.click();
    }, selectors.MODEL_SELECTOR, selectors.ALL_BUTTONS);

    await new Promise((r) => setTimeout(r, 350));

    return await page.evaluate(({ kw, idx, rowSel, btnSel }) => {
      const clean = (s) => (s || '').replace(/\s+New$/i, '').replace(/\s+/g, ' ').trim();
      const rows = Array.from(document.querySelectorAll(rowSel)).filter((el) => el.offsetParent !== null);
      if (rows.length > 0) {
        let match = null;
        if (kw) match = rows.find((el) => clean(el.innerText || el.textContent).toLowerCase() === kw.toLowerCase());
        if (!match && Number.isInteger(idx) && rows[idx]) match = rows[idx];
        if (match) {
          const selected = clean(match.innerText || match.textContent);
          match.click();
          return { ok: true, selected };
        }
      }
      const allElems = Array.from(document.querySelectorAll(`${btnSel}, option, li, [role="option"]`));
      const option = allElems.find(el => (el.innerText || el.textContent || '').toLowerCase().includes(String(kw || '').toLowerCase()));
      if (option) {
        const selected = clean(option.innerText || option.textContent);
        option.click();
        return { ok: true, selected };
      }
      return { ok: false, error: 'Model seçeneği bulunamadı.' };
    }, { kw: modelKeyword, idx: targetIndex, rowSel: MODEL_ROW_SELECTOR, btnSel: selectors.ALL_BUTTONS });
  });

  if (res && !res.error && res.ok !== false) {
    const label = res.selected || modelKeyword;
    await bot.answerCallbackQuery(query.id, { text: `Model ${label} olarak değiştirildi.` }).catch(() => {});
    await bot.editMessageText(`✅ **Model Değiştirildi:** \`${label}\``, {
      chat_id: chatId,
      message_id: query.message.message_id,
      parse_mode: 'Markdown'
    }).catch(() => {});
  } else {
    const reason = res?.error || 'Masaüstü bağlantısı yok.';
    await bot.answerCallbackQuery(query.id, { text: reason }).catch(() => {});
  }
}

module.exports = {
  showModelSelector,
  changeModel
};
