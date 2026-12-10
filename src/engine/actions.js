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
    if (typeof page.bringToFront === 'function') await page.bringToFront();
    await page.waitForSelector(selectors.CHAT_INPUT, { timeout: 5000, visible: true });
    const baselineUsers = await page.$$eval(selectors.USER_MESSAGE, (nodes) => nodes.length);
    const inputState = await page.evaluate((inputSelector) => {
      const input = document.querySelector(inputSelector);
      if (!input) return { focused: false, hasContent: false };
      input.click();
      input.focus();
      const text = (input.innerText || input.textContent || '').trim();
      return { focused: document.activeElement === input || input.contains(document.activeElement), hasContent: text.length > 0 };
    }, selectors.CHAT_INPUT);
    if (!inputState.focused) return { ok: false, code: 'CHAT_INPUT_NOT_FOCUSED', message: 'Antigravity message input could not be focused.' };

    if (inputState.hasContent) {
      await page.keyboard.down('Control');
      await page.keyboard.press('A');
      await page.keyboard.up('Control');
      await page.keyboard.press('Backspace');
    }
    await insertNativeText(page, text);
    await new Promise((resolve) => setTimeout(resolve, 80));
    const client = await page.createCDPSession();
    try {
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    } finally {
      await client.detach().catch(() => {});
    }
    await page.waitForFunction((userSelector, previousCount) => document.querySelectorAll(userSelector).length > previousCount, { timeout: 5000 }, selectors.USER_MESSAGE, baselineUsers);
    return { ok: true, action: 'send-message', verified: true };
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


async function stopExecution(page) {
  if (!page) return { ok: false, code: 'NO_PAGE' };
  try {
    const result = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button,[role="button"]'));
      const candidates = buttons.filter((button) => {
        const testId = (button.getAttribute('data-testid') || '').trim().toLowerCase();
        const aria = (button.getAttribute('aria-label') || '').trim().toLowerCase();
        return (testId === 'input-cancel-button' || aria === 'stop execution') && !button.disabled;
      });
      const visible = candidates.filter((button) => button.offsetParent !== null);
      const target = visible.at(-1) || candidates.at(-1);
      if (!target) return { ok: false, code: 'STOP_CONTROL_NOT_FOUND' };
      target.click();
      return { ok: true, action: 'stop-execution' };
    });
    return result || { ok: false, code: 'STOP_FAILED' };
  } catch (error) {
    return { ok: false, code: 'STOP_FAILED', message: error?.message || String(error) };
  }
}

function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = { typeAndSend, stopExecution, clickButtonByIndex, clickSidebarItem, wait };
