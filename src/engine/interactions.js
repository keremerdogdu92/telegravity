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

  const modern = await page.evaluate(() => Boolean(document.querySelector('input[name^="ask-question-"]'))).catch(() => false);
  if (modern) {
    const result = await page.evaluate(({ expected, actionName, index }) => {
      const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
      const inputs = Array.from(document.querySelectorAll('input[name^="ask-question-"]')).filter((input) => input.offsetParent !== null || input.closest('label')?.offsetParent !== null);
      if (!inputs.length) return { ok: false, code: 'QUESTION_NOT_FOUND' };
      const groupName = inputs[0].name;
      const grouped = inputs.filter((input) => input.name === groupName);
      const standard = grouped.filter((input) => input.value !== '__write_in__');
      const labels = standard.map((input, inputIndex) => {
        let text = clean((input.closest('label') || input.parentElement)?.innerText || (input.closest('label') || input.parentElement)?.textContent) || `Option ${inputIndex + 1}`;
        return text.replace(/^\d+\s+/, '');
      });
      if (labels.join('|') !== expected.options.map((item) => item.text).join('|')) return { ok: false, code: 'STALE_QUESTION' };
      if (actionName === 'single' || actionName === 'multi') {
        if (!standard[index]) return { ok: false, code: 'OPTION_NOT_FOUND' };
        standard[index].click();
        return { ok: true, action: actionName, index, needsSubmit: actionName === 'single' };
      }
      if (actionName === 'submit') return { ok: true, action: 'submit', needsSubmit: true };
      if (actionName === 'skip') {
        const skip = document.querySelector('[data-testid="interaction-skip-button"]');
        if (!skip) return { ok: false, code: 'SKIP_NOT_FOUND' };
        skip.click();
        return { ok: true, action: 'skip' };
      }
      return { ok: false, code: 'UNKNOWN_QUESTION_ACTION' };
    }, { expected: interaction, actionName: action, index: optionIndex });

    if (!result?.ok || !result.needsSubmit) return result;
    await new Promise((resolve) => setTimeout(resolve, 120));
    const submitted = await page.evaluate(() => {
      const submit = document.querySelector('[data-testid="interaction-continue-button"]');
      if (!submit || submit.disabled) return false;
      submit.click();
      return true;
    }).catch(() => false);
    return submitted ? { ok: true, action: action === 'single' ? 'single' : 'submit', index: optionIndex } : { ok: false, code: 'SUBMIT_NOT_READY' };
  }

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

function questionId(question, options, conversationId = '') {
  return shortId('question', options.length, `${conversationId}|${question}|${options.map((item) => item.text).join('|')}`);
}

function toolRequestId(command, title = '', conversationId = '') {
  return shortId('tool', 0, `${conversationId}|${title}|${command}`);
}

async function activateToolAction(page, interaction, action) {
  if (!page || !interaction) return { ok: false, code: 'STALE_TOOL_REQUEST' };
  return page.evaluate(({ expectedCommand, actionName }) => {
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const host = Array.from(document.querySelectorAll('div')).find((node) => typeof node.className === 'string' && node.className.includes('group/run-command'));
    const currentCommand = clean(host?.querySelector('pre')?.innerText || host?.querySelector('pre')?.textContent);
    if (!host || !currentCommand || !currentCommand.includes(expectedCommand)) return { ok: false, code: 'STALE_TOOL_REQUEST' };
    const selector = actionName === 'run' ? '[data-testid="interaction-continue-button"]' : '[data-testid="interaction-skip-button"]';
    const button = document.querySelector(selector);
    if (!button) return { ok: false, code: 'TOOL_ACTION_NOT_FOUND' };
    button.click();
    return { ok: true, action: actionName, command: currentCommand };
  }, { expectedCommand: interaction.command, actionName: action });
}

module.exports = { discoverApprovals, activateApproval, activateQuestionAction, activateToolAction, questionId, toolRequestId };
