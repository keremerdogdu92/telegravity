// src/engine/actions.js
// Performs verified Antigravity UI actions through Puppeteer while preferring stable semantic selectors and native Chromium input events.

const selectors = require('./selectors');

async function insertNativeText(page, text) {
  const client = await page.createCDPSession();
  try {
    await client.send('Input.insertText', { text });
  } finally {
    await client.detach().catch(() => {});
  }
}

async function typeAndSend(page, text) {
  if (!page || typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, code: 'INVALID_INPUT', message: 'A non-empty message is required.' };
  }

  try {
    await page.waitForSelector(selectors.CHAT_INPUT, { timeout: 5000, visible: true });
    const focused = await page.evaluate((inputSelector) => {
      const input = document.querySelector(inputSelector);
      if (!input) return false;
      input.click();
      input.focus();
      return document.activeElement === input || input.contains(document.activeElement);
    }, selectors.CHAT_INPUT);

    if (!focused) return { ok: false, code: 'CHAT_INPUT_NOT_FOCUSED', message: 'Antigravity message input could not be focused.' };

    await page.keyboard.down('Control');
    await page.keyboard.press('A');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await insertNativeText(page, text);

    await page.waitForFunction((sendSelector) => {
      const button = document.querySelector(sendSelector);
      return Boolean(button && !button.disabled && button.getAttribute('aria-disabled') !== 'true');
    }, { timeout: 3000 }, selectors.SEND_BUTTON);

    const sent = await page.evaluate((sendSelector) => {
      const button = document.querySelector(sendSelector);
      if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
      button.click();
      return true;
    }, selectors.SEND_BUTTON);

    return sent
      ? { ok: true, action: 'send-message' }
      : { ok: false, code: 'SEND_BUTTON_NOT_AVAILABLE', message: 'Antigravity send button was not available.' };
  } catch (error) {
    return { ok: false, code: 'SEND_MESSAGE_FAILED', message: error?.message || String(error) };
  }
}

async function clickButtonByIndex(page, index) {
  return await page.evaluate((idx, btnSel, keywords) => {
    const allElements = Array.from(document.querySelectorAll(btnSel));
    const approvalBtns = allElements.filter(el => {
      const txt = (el.innerText || el.textContent || '').toLowerCase();
      return keywords.some(k => txt.includes(k));
    });
    if (approvalBtns[idx]) {
      approvalBtns[idx].click();
      return true;
    }
    return false;
  }, index, selectors.ALL_BUTTONS, selectors.APPROVAL_KEYWORDS);
}

async function clickSidebarItem(page, textSnippet) {
  return await page.evaluate((snippet, sidebarSelector) => {
    const sidebar = document.querySelector(sidebarSelector) || document.body;
    const items = Array.from(sidebar.querySelectorAll('div, span, li, button, a'));
    const targetEl = items.find(el => (el.innerText || el.textContent || '').trim().includes(snippet));
    if (!targetEl) return false;
    targetEl.click();
    return true;
  }, textSnippet, selectors.SIDEBAR);
}

function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = { typeAndSend, clickButtonByIndex, clickSidebarItem, wait };
