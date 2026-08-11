// src/engine/state-extractor.js
// Extracts a normalized, visible Antigravity conversation snapshot including user messages, assistant responses, visible thought activity, and generation state.

function normalizeExtractedState(raw = {}) {
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  const active = Boolean(raw.active);
  const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant') || null;

  return {
    status: active ? 'thinking' : (latestAssistant ? 'idle' : 'ready'),
    active,
    activityText: raw.activityText || (active ? 'Working' : null),
    messages,
    latestAssistant,
    capturedAt: Date.now()
  };
}

async function extractAgentState(page) {
  if (!page) return normalizeExtractedState();

  const raw = await page.evaluate(() => {
    const clean = (value) => (value || '').replace(/\u00a0/g, ' ').trim();
    const messageNodes = Array.from(document.querySelectorAll('[aria-label="User message"], [aria-label="Agent response"]'));
    let userIndex = 0;
    let assistantIndex = 0;

    const messages = messageNodes.map((node) => {
      const role = node.getAttribute('aria-label') === 'User message' ? 'user' : 'assistant';
      const index = role === 'user' ? userIndex++ : assistantIndex++;
      const rawText = clean(node.innerText || node.textContent);

      if (role === 'user') {
        return { id: `user:${index}`, role, text: rawText, thought: null };
      }

      const buttons = Array.from(node.querySelectorAll('button'));
      const thoughtButton = buttons.find((button) => /^(thinking(?:\.*)?|thought for\s+\d+(?:\.\d+)?s)$/i.test(clean(button.innerText || button.textContent)));
      if (!thoughtButton) {
        return { id: `assistant:${index}`, role, text: rawText, rawText, thought: null };
      }

      const headerText = clean(thoughtButton.innerText || thoughtButton.textContent);
      const live = /^thinking/i.test(headerText);
      const headerContainer = thoughtButton.parentElement;
      const contentContainer = headerContainer?.nextElementSibling || null;
      const contentText = clean(contentContainer?.innerText || contentContainer?.textContent);

      if (live) {
        return {
          id: `assistant:${index}`,
          role,
          text: '',
          rawText,
          thought: { header: headerText, text: contentText || null, live: true }
        };
      }

      return {
        id: `assistant:${index}`,
        role,
        text: contentText || rawText.replace(/^Thought for\s+\d+(?:\.\d+)?s\s*/i, '').trim(),
        rawText,
        thought: { header: headerText, text: null, live: false }
      };
    });

    const loading = document.querySelector('[data-testid="agent-loading"]');
    const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
    const thoughtLive = Boolean(latestAssistant?.thought?.live);
    const activityText = clean(loading?.innerText || loading?.textContent) || (thoughtLive ? latestAssistant.thought.header : null);

    return { active: Boolean(loading) || thoughtLive, activityText, messages };
  });

  return normalizeExtractedState(raw);
}

module.exports = { extractAgentState, normalizeExtractedState };
