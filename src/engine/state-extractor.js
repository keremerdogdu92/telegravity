// src/engine/state-extractor.js
// Extracts normalized visible Antigravity conversation state, activity, approvals, and interactive questions.

const { questionId, toolRequestId } = require('./interactions');

function normalizeExtractedState(raw = {}) {
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  const active = Boolean(raw.active);
  const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant') || null;
  return {
    status: raw.question ? 'waiting_question' : raw.toolRequest ? 'waiting_tool' : raw.approvals?.length ? 'waiting_approval' : active ? 'thinking' : latestAssistant ? 'idle' : 'ready',
    active,
    activityText: raw.activityText || (active ? 'Working' : null),
    conversationId: raw.conversationId || null,
    messages,
    latestAssistant,
    approvals: Array.isArray(raw.approvals) ? raw.approvals : [],
    question: raw.question || null,
    toolRequest: raw.toolRequest || null,
    capturedAt: Date.now()
  };
}

async function extractAgentState(page) {
  if (!page) return normalizeExtractedState();
  const raw = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const conversationId = location.pathname.match(/\/c\/([^/?#]+)/)?.[1] || null;
    const messagePrefix = conversationId || 'unscoped';
    const messageNodes = Array.from(document.querySelectorAll('[aria-label="User message"], [aria-label="Agent response"]'));
    let userIndex = 0;
    let assistantIndex = 0;
    const messages = messageNodes.map((node) => {
      const role = node.getAttribute('aria-label') === 'User message' ? 'user' : 'assistant';
      const index = role === 'user' ? userIndex++ : assistantIndex++;
      const rawText = (node.innerText || node.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (role === 'user') return { id: `${messagePrefix}:user:${index}`, role, text: rawText, thought: null };
      const buttons = Array.from(node.querySelectorAll('button'));
      const thoughtButton = buttons.find((button) => /^(thinking(?:\.*)?|thought for\s+\d+(?:\.\d+)?s)$/i.test(clean(button.innerText || button.textContent)));
      const workedButton = buttons.find((button) => /^worked for\s+.+$/i.test(clean(button.innerText || button.textContent)));
      const worked = workedButton ? clean(workedButton.innerText || workedButton.textContent) : null;
      if (!thoughtButton) return { id: `${messagePrefix}:assistant:${index}`, role, text: rawText, rawText, thought: null, worked };
      const header = clean(thoughtButton.innerText || thoughtButton.textContent);
      const live = /^thinking/i.test(header);
      const content = thoughtButton.parentElement?.nextElementSibling;
      const contentText = (content?.innerText || content?.textContent || '').replace(/\u00a0/g, ' ').trim();
      return live
        ? { id: `${messagePrefix}:assistant:${index}`, role, text: '', rawText, thought: { header, text: contentText || null, live: true }, worked }
        : { id: `${messagePrefix}:assistant:${index}`, role, text: contentText || rawText.replace(/^Thought for\s+\d+(?:\.\d+)?s\s*/i, '').replace(/^Worked for\s+[^\n]+\s*/i, '').trim(), rawText, thought: { header, text: null, live: false }, worked };
    });

    const approvalKeywords = ['allow', 'yes', 'proceed', 'approve', 'deny', 'reject', 'always'];
    const approvalElements = Array.from(document.querySelectorAll('button, [role="button"]')).filter((element) => {
      const text = clean(element.innerText || element.textContent).toLowerCase();
      return text && approvalKeywords.some((keyword) => text.includes(keyword));
    });
    const approvals = approvalElements.map((element, index) => {
      const text = clean(element.innerText || element.textContent);
      const id = `a${index}_${text.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'action'}`;
      element.setAttribute('data-telegravity-approval-id', id);
      return { id, text, index };
    });

    let question = null;
    const askInputs = Array.from(document.querySelectorAll('input[name^="ask-question-"]')).filter((input) => input.offsetParent !== null || input.closest('label')?.offsetParent !== null);
    if (askInputs.length) {
      const groupName = askInputs[0].name;
      const grouped = askInputs.filter((input) => input.name === groupName);
      const group = grouped[0].closest('[role="radiogroup"], [role="group"]') || grouped[0].parentElement;
      const card = group?.parentElement || group;
      const title = clean(card?.querySelector('p')?.innerText || card?.querySelector('p')?.textContent) || 'Antigravity question';
      const standardInputs = grouped.filter((input) => input.value !== '__write_in__');
      const options = standardInputs.map((input, index) => {
        const label = input.closest('label') || input.parentElement;
        let text = clean(label?.innerText || label?.textContent) || `Option ${index + 1}`;
        text = text.replace(/^\d+\s+/, '');
        return { index, text, selected: Boolean(input.checked), value: input.value };
      });
      question = { title, options, multi: grouped.some((input) => input.type === 'checkbox'), writeIn: grouped.some((input) => input.value === '__write_in__'), source: 'ask-card' };
    } else {
      const modal = Array.from(document.querySelectorAll('[role="dialog"], [class*="modal"], [class*="dialog"]')).filter((element) => element.offsetParent !== null).at(-1);
      if (modal) {
        const radios = Array.from(modal.querySelectorAll('input[type="radio"]'));
        const checkboxes = Array.from(modal.querySelectorAll('input[type="checkbox"]'));
        const inputs = checkboxes.length ? checkboxes : radios;
        if (inputs.length) {
          const title = clean((modal.querySelector('h1,h2,h3,h4,[class*="title"],[class*="header"],p') || {}).textContent) || 'Antigravity question';
          const options = inputs.map((input, index) => {
            const label = input.closest('label') || input.parentElement;
            return { index, text: clean(label?.innerText || label?.textContent) || `Option ${index + 1}`, selected: Boolean(input.checked) };
          });
          question = { title, options, multi: checkboxes.length > 0, writeIn: false, source: 'modal' };
        }
      }
    }

    const runHost = Array.from(document.querySelectorAll('div')).find((node) => typeof node.className === 'string' && node.className.includes('group/run-command'));
    const continueButton = document.querySelector('[data-testid="interaction-continue-button"]');
    const skipButton = document.querySelector('[data-testid="interaction-skip-button"]');
    let toolRequest = null;
    if (runHost && (continueButton || skipButton)) {
      const command = clean(runHost.querySelector('pre')?.innerText || runHost.querySelector('pre')?.textContent);
      const titleButton = Array.from(document.querySelectorAll('button')).find((button) => /^Run\s+.+\?$/i.test(clean(button.innerText || button.textContent)));
      toolRequest = { title: clean(titleButton?.innerText || titleButton?.textContent) || 'Run command?', command, canRun: Boolean(continueButton), canSkip: Boolean(skipButton) };
    }

    const loading = document.querySelector('[data-testid="agent-loading"]');
    const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
    const thoughtLive = Boolean(latestAssistant?.thought?.live);
    const activityText = clean(loading?.innerText || loading?.textContent) || (thoughtLive ? latestAssistant.thought.header : null);
    return { conversationId, active: Boolean(loading) || thoughtLive, activityText, messages, approvals, question, toolRequest };
  });
  if (raw.question) raw.question.id = questionId(raw.question.title, raw.question.options, raw.conversationId);
  if (raw.toolRequest) raw.toolRequest.id = toolRequestId(raw.toolRequest.command, raw.toolRequest.title, raw.conversationId);
  return normalizeExtractedState(raw);
}

module.exports = { extractAgentState, normalizeExtractedState };
