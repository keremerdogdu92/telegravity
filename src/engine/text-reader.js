// src/engine/text-reader.js
// Provides the legacy last-response API on top of the structured Antigravity state extractor.

const { extractAgentState } = require('./state-extractor');

async function readLastAgentResponse(page) {
  if (!page) return { text: '', isComplete: false };

  try {
    const state = await extractAgentState(page);
    const latest = state.latestAssistant;
    return {
      text: latest?.text || '',
      rawText: latest?.rawText || latest?.text || '',
      thought: latest?.thought || null,
      isComplete: Boolean(latest) && !state.active,
      status: state.status
    };
  } catch (err) {
    return { text: '', isComplete: false, error: err.message };
  }
}

module.exports = { readLastAgentResponse };
