const selectors = require('./selectors');

async function typeAndSend(page, text) {
  await page.waitForSelector(selectors.CHAT_INPUT, { timeout: 5000 });
  await page.focus(selectors.CHAT_INPUT);
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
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
  return await page.evaluate((snippet) => {
    const sidebar = document.querySelector('aside') || document.body;
    const items = Array.from(sidebar.querySelectorAll('div, span, li, button'));
    const targetEl = items.find(el => {
      const txt = (el.innerText || el.textContent || '').trim();
      return txt.includes(snippet);
    });
    if (targetEl) {
      targetEl.click();
      return true;
    }
    return false;
  }, textSnippet);
}

function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

module.exports = {
  typeAndSend,
  clickButtonByIndex,
  clickSidebarItem,
  wait
};
