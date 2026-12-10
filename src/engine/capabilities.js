// src/engine/capabilities.js
// Detects which Antigravity DOM capabilities are available in the current build without reading project/source contents.

async function detectCapabilities(page) {
  if (!page) return { connected: false };
  return page.evaluate(() => {
    const exists = (selector) => Boolean(document.querySelector(selector));
    const count = (selector) => document.querySelectorAll(selector).length;
    const testIds = Array.from(document.querySelectorAll('[data-testid]')).map((node) => node.getAttribute('data-testid') || '').filter((id) => id !== 'permissions-selector-trigger');
    const classes = Array.from(document.querySelectorAll('[class]')).map((node) => typeof node.className === 'string' ? node.className : '');
    const marker = (pattern) => testIds.some((id) => pattern.test(id)) || classes.some((value) => pattern.test(value));
    return {
      connected: true,
      composer: exists('[aria-label="Message input"][contenteditable="true"]'),
      sendControl: exists('[data-testid="send-button"], button[aria-label="Send message"]') || exists('[aria-label="Message input"][contenteditable="true"]'),
      conversationView: exists('[data-testid="conversation-view"]'),
      responseReader: count('[data-testid="agent-response"], [aria-label="Agent response"]') > 0,
      projectRows: count('[data-testid="project-header"]') || Array.from(document.querySelectorAll('button')).filter((node) => node.classList.contains('group/headerbtn')).length,
      conversationIds: count('[data-testid="conversation-row-sidebar"][data-cascade-id]'),
      projectSection: Array.from(document.querySelectorAll('[data-testid="section-header"]')).some((node) => (node.textContent || '').trim().toLowerCase() === 'projects'),
      liveActivity: exists('[data-testid="agent-loading"], [data-testid="input-cancel-button"]:not([disabled]), [data-testid="conversation-view"] [data-testid="status-loading-spinner"]'),
      thoughtUi: Array.from(document.querySelectorAll('[data-testid="agent-response"] button, [aria-label="Agent response"] button')).some((button) => button.getAttribute('data-testid') === 'worked-for-collapsible' || /^(thinking|thought for|worked for)/i.test((button.textContent || '').trim())),
      approvalUi: marker(/approval|approve|allow|permission/i),
      questionUi: count('input[name^="ask-question-"], [role="dialog"] input[type="radio"], [role="dialog"] input[type="checkbox"]') > 0,
      toolUi: marker(/tool[-_ ]?call|tool-call|agent-tool/i),
      terminalUi: marker(/terminal|command[-_ ]?run|run-command/i),
      fileEditUi: marker(/file[-_ ]?edit|edit[-_ ]?file|file[-_ ]?change|diff[-_ ]?block|apply[-_ ]?patch/i),
      planUi: marker(/plan|todo|task-step/i)
    };
  });
}

module.exports = { detectCapabilities };
