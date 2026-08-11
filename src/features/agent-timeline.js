// src/features/agent-timeline.js
// Converts the structured Antigravity snapshot into a concise user-visible activity timeline.

function buildTimeline(state) {
  const events = [];
  const latest = state?.latestAssistant;
  if (state?.active) {
    events.push({ type: 'activity', label: state.activityText || 'Working' });
  }
  if (latest?.thought?.live) {
    events.push({ type: 'thinking', label: latest.thought.header, detail: latest.thought.text || null });
  } else if (latest?.thought?.header) {
    events.push({ type: 'thought', label: latest.thought.header });
  }
  if (latest?.worked) events.push({ type: 'worked', label: latest.worked });
  if (state?.toolRequest) {
    events.push({ type: 'tool_request', label: state.toolRequest.title, detail: state.toolRequest.command || null });
  }
  if (state?.question) events.push({ type: 'question', label: state.question.title });
  for (const approval of state?.approvals || []) events.push({ type: 'approval', label: approval.text });
  if (!state?.active && !state?.toolRequest && latest?.text) {
    events.push({ type: 'answer', label: 'Response ready', detail: latest.text });
  }
  return events;
}

function formatTimeline(state) {
  const icons = { activity: '\u23F3', thinking: '\uD83E\uDDE0', thought: '\uD83E\uDDE0', worked: '\u2699\uFE0F', tool_request: '\uD83D\uDEE0\uFE0F', question: '\u2753', approval: '\u26A0\uFE0F', answer: '\u2705' };
  const events = buildTimeline(state);
  if (!events.length) return '\uD83D\uDCCB *Agent Timeline*\n\nNo visible agent activity yet.';
  const lines = events.map((event) => {
    let line = `${icons[event.type] || '-'} ${event.label}`;
    if (event.detail && event.type !== 'answer') line += `\n   ${String(event.detail).slice(0, 500)}`;
    return line;
  });
  return `\uD83D\uDCCB *Agent Timeline*\n\n${lines.join('\n\u2193\n')}`;
}

module.exports = { buildTimeline, formatTimeline };
