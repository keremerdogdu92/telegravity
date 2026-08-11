// src/engine/interactions.js
// Discovers and activates stable DOM interaction identities for approvals and question controls.

const crypto = require('crypto');
const selectors = require('./selectors');

function shortId(kind, index, text) {
  return crypto.createHash('sha1').update(`${kind}:${index}:${text}`).digest('hex').slice(0, 10);
}

async function discoverApprovals(page) {
  if (!page) return [];
  return page.evaluate((buttonSelector, keywords) => {
    const normalize = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const candidates = Array.from(document.querySelectorAll(buttonSelector)).filter((element) => {
      const text = normalize(element.innerText || element.textContent).toLowerCase();
      return text && keywords.some((keyword) => text.includes(keyword));
    });
    return candidates.map((element, index) => {
      const text = normalize(element.innerText || element.textContent);
      const id = `a${index}_${text.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'action'}`;
      element.setAttribute('data-telegravity-approval-id', id);
      return { id, index, text };
    });
  }, selectors.ALL_BUTTONS, selectors.APPROVAL_KEYWORDS);
}

async function activateApproval(page, interactionId) {
  if (!page || !interactionId) return { ok: false, code: 'INVALID_APPROVAL' };
  return page.evaluate((id, buttonSelector, keywords) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    let element = document.querySelector(`[data-telegravity-approval-id="${CSS.escape(id)}"]`);
    if (!element) {
      const candidates = Array.from(document.querySelectorAll(buttonSelector)).filter((candidate) => {
        const text = clean(candidate.innerText || candidate.textContent).toLowerCase();
        return text && keywords.some((keyword) => text.includes(keyword));
      });
      element = candidates.find((candidate, index) => {
        const text = clean(candidate.innerText || candidate.textContent);
        const candidateId = `a${index}_${text.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'action'}`;
        return candidateId === id;
      });
    }
    if (!element) return { ok: false, code: 'STALE_APPROVAL' };
    element.click();
    return { ok: true, action: 'approval', id };
  }, interactionId, selectors.ALL_BUTTONS, selectors.APPROVAL_KEYWORDS);
}

async function activateQuestionAction(page, interaction, action, optionIndex = null) {
  if (!page || !interaction) return { ok: false, code: 'STALE_QUESTION' };
  return page.evaluate(({ expected, actionName, index }) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const modal = Array.from(document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="dialog"]')).filter((element) => element.offsetParent !== null).at(-1);
    if (!modal) return { ok: false, code: 'QUESTION_NOT_FOUND' };
    const radios = Array.from(modal.querySelectorAll('input[type="radio"]'));
    const checkboxes = Array.from(modal.querySelectorAll('input[type="checkbox"]'));
    const inputs = checkboxes.length ? checkboxes : radios;
    const labels = inputs.map((input, inputIndex) => clean((input.closest('label') || input.parentElement)?.innerText || (input.closest('label') || input.parentElement)?.textContent) || `Option ${inputIndex + 1}`);
    if (labels.join('|') !== expected.options.map((item) => item.text).join('|')) return { ok: false, code: 'STALE_QUESTION' };
    if (actionName === 'single' || actionName === 'multi') {
      if (!inputs[index]) return { ok: false, code: 'OPTION_NOT_FOUND' };
      inputs[index].click();
      if (actionName === 'single') {
        const submit = modal.querySelector('button[type="submit"]') || Array.from(modal.querySelectorAll('button')).find((button) => /submit|continue|send|done/i.test(clean(button.innerText || button.textContent)));
        if (submit) submit.click();
      }
      return { ok: true, action: actionName, index };
    }
    if (actionName === 'submit') {
      const submit = modal.querySelector('button[type="submit"]') || Array.from(modal.querySelectorAll('button')).find((button) => /submit|continue|send|done/i.test(clean(button.innerText || button.textContent)));
      if (!submit) return { ok: false, code: 'SUBMIT_NOT_FOUND' };
      submit.click();
      return { ok: true, action: 'submit' };
    }
    if (actionName === 'skip') {
      const skip = Array.from(modal.querySelectorAll('button')).find((button) => /skip/i.test(clean(button.innerText || button.textContent)));
      if (!skip) return { ok: false, code: 'SKIP_NOT_FOUND' };
      skip.click();
      return { ok: true, action: 'skip' };
    }
    return { ok: false, code: 'UNKNOWN_QUESTION_ACTION' };
  }, { expected: interaction, actionName: action, index: optionIndex });
}

function questionId(question, options) {
  return shortId('question', options.length, `${question}|${options.map((item) => item.text).join('|')}`);
}

module.exports = { discoverApprovals, activateApproval, activateQuestionAction, questionId };
