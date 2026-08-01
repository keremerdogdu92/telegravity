const selectors = require('./selectors');

async function readLastAgentResponse(page) {
  if (!page) return { text: '', isComplete: false };
  try {
    const result = await page.evaluate((btnSel) => {
      const selectorsList = [
        '[class*="message"][class*="assistant"]',
        '[class*="response"]',
        '[class*="agent-message"]',
        '.chat-message:last-child',
        'main div:last-child'
      ];

      for (const sel of selectorsList) {
        const elems = document.querySelectorAll(sel);
        if (elems.length > 0) {
          const last = elems[elems.length - 1];
          const txt = (last.innerText || last.textContent || '').trim();
          if (txt.length > 0) {
            return {
              text: txt,
              isComplete: true
            };
          }
        }
      }
      return { text: '', isComplete: false };
    }, selectors.ALL_BUTTONS);

    return result;
  } catch (err) {
    return { text: '', isComplete: false, error: err.message };
  }
}

module.exports = {
  readLastAgentResponse
};
