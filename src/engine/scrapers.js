// src/engine/scrapers.js
// Compatibility facade for legacy feature modules while discovery migrates to structured interaction/navigation engines.

const { discoverApprovals } = require('./interactions');
const { discoverNavigation } = require('./navigation');

async function getApprovalButtons(page) {
  const items = await discoverApprovals(page);
  return items.map((item) => ({ ...item, idx: item.index }));
}

async function getQuestionModal(page) {
  if (!page) return { found: false };
  try {
    return await page.evaluate(() => {
      const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
      const modal = Array.from(document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="dialog"]')).filter((item) => item.offsetParent !== null).at(-1);
      if (!modal) return { found: false };
      const radios = Array.from(modal.querySelectorAll('input[type="radio"]'));
      const checkboxes = Array.from(modal.querySelectorAll('input[type="checkbox"]'));
      const inputs = checkboxes.length ? checkboxes : radios;
      if (!inputs.length) return { found: false };
      const titleEl = modal.querySelector('h1,h2,h3,h4,[class*="title"],[class*="header"],p');
      return {
        found: true,
        question: clean(titleEl?.innerText || titleEl?.textContent) || 'Antigravity question',
        options: inputs.map((input, index) => {
          const label = input.closest('label') || input.parentElement;
          return { text: clean(label?.innerText || label?.textContent) || `Option ${index + 1}`, selected: Boolean(input.checked), index };
        }),
        isMultiSelect: checkboxes.length > 0
      };
    });
  } catch { return { found: false }; }
}

async function getHierarchicalProjectsAndThreads(page) {
  const navigation = await discoverNavigation(page);
  if (!navigation.projects.length) {
    return [{ id: 'current', name: 'Current workspace', threads: navigation.conversations.map((item) => ({ ...item, title: item.title })) }];
  }
  return navigation.projects.map((project) => ({ ...project, threads: navigation.conversations.map((item) => ({ ...item, title: item.title })) }));
}

module.exports = { getApprovalButtons, getQuestionModal, getHierarchicalProjectsAndThreads };
