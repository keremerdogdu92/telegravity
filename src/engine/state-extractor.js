// src/engine/state-extractor.js
// Extracts normalized visible Antigravity conversation state, activity, approvals, and interactive questions.

const { questionId, toolRequestId } = require('./interactions');

function normalizeExtractedState(raw = {}) {
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  const active = Boolean(raw.active);
  const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant') || null;
  const rawSignals = raw.signals || {};
  const rawProgress = raw.progress || {};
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
    signals: {
      hasCancelButton: Boolean(rawSignals.hasCancelButton),
      hasAgentLoading: Boolean(rawSignals.hasAgentLoading),
      hasConvSpinner: Boolean(rawSignals.hasConvSpinner),
      hasLiveThought: Boolean(rawSignals.hasLiveThought),
      hasRunningTool: Boolean(rawSignals.hasRunningTool),
      hasPendingInteraction: Boolean(rawSignals.hasPendingInteraction || raw.question || raw.toolRequest || raw.approvals?.length),
      hasWorkedFor: Boolean(rawSignals.hasWorkedFor || latestAssistant?.worked),
      hasResponseToolbar: Boolean(rawSignals.hasResponseToolbar),
      hasSendReady: Boolean(rawSignals.hasSendReady),
      hasPendingPlanSteps: Boolean(rawSignals.hasPendingPlanSteps)
    },
    progress: {
      planSteps: Array.isArray(rawProgress.planSteps) ? rawProgress.planSteps : [],
      toolCalls: Array.isArray(rawProgress.toolCalls) ? rawProgress.toolCalls : [],
      worked: rawProgress.worked || latestAssistant?.worked || null,
      thought: rawProgress.thought || latestAssistant?.thought || null
    },
    contextUsage: raw.contextUsage && Number.isFinite(raw.contextUsage.percent)
      ? { percent: Number(raw.contextUsage.percent), label: raw.contextUsage.label || `Context ${raw.contextUsage.percent}%` }
      : null,
    activeModel: raw.activeModel || null,
    capturedAt: Date.now()
  };
}

async function extractAgentState(page) {
  if (!page) return normalizeExtractedState();
  const raw = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const conversationId = location.pathname.match(/\/c\/([^/?#]+)/)?.[1] || null;
    const messagePrefix = conversationId || 'unscoped';
    const messageNodes = Array.from(document.querySelectorAll('[data-testid="user-message"], [aria-label="User message"], [data-testid="agent-response"], [aria-label="Agent response"]'));
    let userIndex = 0;
    let assistantIndex = 0;
    const stripAssistantChrome = (node) => {
      const clone = node.cloneNode(true);
      const chromeSelectors = [
        'style',
        'script',
        'noscript',
        'template',
        'svg',
        '.sr-only',
        '[data-testid="worked-for-collapsible"]',
        '[data-testid="step-plan-chip"]',
        '[data-testid="step-plan"]',
        '[data-testid="tool-group-collapsible"]',
        '[data-testid="turn-cards-container"]',
        '[data-testid="cascade-system-message-toolbar"]',
        '[data-testid="status-loading-spinner"]'
      ];
      for (const sel of chromeSelectors) {
        for (const el of clone.querySelectorAll(sel)) el.remove();
      }
      const blockTags = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE', 'TR', 'SECTION', 'ARTICLE', 'HR']);
      const parts = [];
      const walk = (el) => {
        if (el.nodeType === 3) {
          parts.push(el.nodeValue || '');
          return;
        }
        if (el.nodeType !== 1) return;
        const tag = el.tagName;
        if (tag === 'BR') { parts.push('\n'); return; }
        const isBlock = blockTags.has(tag);
        if (isBlock && parts.length && !parts[parts.length - 1].endsWith('\n')) parts.push('\n');
        for (const child of el.childNodes) walk(child);
        if (isBlock && parts.length && !parts[parts.length - 1].endsWith('\n')) parts.push('\n');
      };
      walk(clone);
      return parts.join('').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    };
    const messages = messageNodes.map((node) => {
      const isUser = node.getAttribute('data-testid') === 'user-message' || node.getAttribute('aria-label') === 'User message';
      const role = isUser ? 'user' : 'assistant';
      const index = role === 'user' ? userIndex++ : assistantIndex++;
      const rawText = (node.innerText || node.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (role === 'user') {
        const contentNode = node.querySelector('[data-testid="user-message-content"]');
        const userText = (contentNode?.innerText || contentNode?.textContent || rawText).replace(/\u00a0/g, ' ').trim();
        return { id: `${messagePrefix}:user:${index}`, role, text: userText, thought: null };
      }
      const buttons = Array.from(node.querySelectorAll('button'));
      const thoughtButton = buttons.find((button) => /^(thinking(?:\.*)?|thought for\s+\d+(?:\.\d+)?s)$/i.test(clean(button.innerText || button.textContent)));
      const workedButton = node.querySelector('[data-testid="worked-for-collapsible"]') || buttons.find((button) => /^worked for\s+.+$/i.test(clean(button.innerText || button.textContent)));
      const worked = workedButton ? clean(workedButton.innerText || workedButton.textContent) : null;
      const cleanedText = node.getAttribute('data-testid') === 'agent-response' ? stripAssistantChrome(node) : rawText;
      if (!thoughtButton) return { id: `${messagePrefix}:assistant:${index}`, role, text: cleanedText, rawText, thought: null, worked };
      const header = clean(thoughtButton.innerText || thoughtButton.textContent);
      const live = /^thinking/i.test(header);
      const content = thoughtButton.parentElement?.nextElementSibling;
      const contentText = (content?.innerText || content?.textContent || '').replace(/\u00a0/g, ' ').trim();
      return live
        ? { id: `${messagePrefix}:assistant:${index}`, role, text: '', rawText, thought: { header, text: contentText || null, live: true }, worked }
        : { id: `${messagePrefix}:assistant:${index}`, role, text: contentText || cleanedText.replace(/^Thought for\s+\d+(?:\.\d+)?s\s*/i, '').replace(/^Worked for\s+[^\n]+\s*/i, '').trim(), rawText, thought: { header, text: null, live: false }, worked };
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
    const cancelBtn = document.querySelector('[data-testid="input-cancel-button"]:not([disabled]), button[aria-label="Stop execution"]:not([disabled])');
    const convView = document.querySelector('[data-testid="conversation-view"]');
    const convSpinner = convView?.querySelector('[data-testid="status-loading-spinner"]') || null;
    const assistantNodes = messageNodes.filter((node) => node.getAttribute('data-testid') === 'agent-response' || node.getAttribute('aria-label') === 'Agent response');
    const latestAssistantNode = assistantNodes.at(-1) || null;

    const planSteps = latestAssistantNode
      ? Array.from(latestAssistantNode.querySelectorAll('[data-testid="step-plan-item"]')).map((item) => {
          const itemText = clean(item.innerText || item.textContent);
          const hasSpinner = Boolean(item.querySelector('[data-testid="status-loading-spinner"]'));
          const lower = itemText.toLowerCase();
          const status = hasSpinner || /\bin progress\b/.test(lower)
            ? 'active'
            : /\bnot started\b|\bpending\b/.test(lower)
              ? 'pending'
              : 'done';
          return { text: itemText.replace(/\s*(In progress|Not started|Completed|Done)\s*$/i, '').trim() || itemText, status };
        }).filter((s) => s.text)
      : [];

    const toolGroupNodes = latestAssistantNode
      ? Array.from(latestAssistantNode.querySelectorAll('[data-testid="tool-group-collapsible"]'))
      : [];
    const toolCalls = toolGroupNodes.map((btn) => {
      const label = clean(btn.getAttribute('aria-label') || btn.innerText || btn.textContent);
      const isRunning = Boolean(btn.querySelector('[data-testid="status-loading-spinner"]')) || /^running\b/i.test(label);
      return { label, status: isRunning ? 'running' : 'done' };
    }).filter((t) => t.label);

    const hasRunningTool = toolCalls.some((t) => t.status === 'running');
    const hasResponseToolbar = Boolean(
      latestAssistantNode?.querySelector('[data-testid="cascade-system-message-toolbar"], [aria-label="Response actions"], button[aria-label="Good response"]')
    );
    const hasSendReady = !cancelBtn && Boolean(
      document.querySelector('[data-testid="send-button"]:not([disabled]), button[aria-label="Send message"]:not([disabled]), [aria-label="Message input"][contenteditable="true"]')
    );
    const hasPendingPlanSteps = planSteps.some((s) => s.status === 'active' || s.status === 'pending');

    const latestToolGroup = toolGroupNodes.at(-1) || Array.from((convView || document).querySelectorAll('[data-testid="tool-group-collapsible"]')).at(-1) || null;
    const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
    const thoughtLive = Boolean(latestAssistant?.thought?.live);
    const active = Boolean(loading || cancelBtn || convSpinner || hasRunningTool) || thoughtLive;
    const toolActivity = active && latestToolGroup ? clean(latestToolGroup.getAttribute('aria-label') || latestToolGroup.innerText || latestToolGroup.textContent) : null;
    const activityText = clean(loading?.innerText || loading?.textContent) || toolActivity || (thoughtLive ? latestAssistant.thought.header : null);
    const signals = {
      hasCancelButton: Boolean(cancelBtn),
      hasAgentLoading: Boolean(loading),
      hasConvSpinner: Boolean(convSpinner),
      hasLiveThought: thoughtLive,
      hasRunningTool,
      hasPendingInteraction: Boolean(question || toolRequest || approvals.length),
      hasWorkedFor: Boolean(latestAssistant?.worked),
      hasResponseToolbar,
      hasSendReady,
      hasPendingPlanSteps
    };
    const progress = {
      planSteps,
      toolCalls,
      worked: latestAssistant?.worked || null,
      thought: latestAssistant?.thought || null
    };
    const contextBtn = document.querySelector('[data-testid="context-usage-indicator"]');
    const contextLabel = clean(contextBtn?.getAttribute('aria-label') || contextBtn?.innerText || '');
    const contextMatch = contextLabel.match(/(\d+)\s*%/);
    const contextUsage = contextMatch ? { percent: Number(contextMatch[1]), label: contextLabel } : null;
    const modelBtn = document.querySelector('[data-testid="model-selector-trigger"]');
    const activeModel = clean(modelBtn?.innerText || modelBtn?.textContent) || null;
    return { conversationId, active, activityText, messages, approvals, question, toolRequest, signals, progress, contextUsage, activeModel };
  });
  if (raw.question) raw.question.id = questionId(raw.question.title, raw.question.options, raw.conversationId);
  if (raw.toolRequest) raw.toolRequest.id = toolRequestId(raw.toolRequest.command, raw.toolRequest.title, raw.conversationId);
  return normalizeExtractedState(raw);
}

module.exports = { extractAgentState, normalizeExtractedState };
