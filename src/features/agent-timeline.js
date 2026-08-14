// src/features/agent-timeline.js
// Converts only visible Antigravity state into a concise semantic activity timeline.

function buildTimeline(state) {
  const events = [];
  const latest = state?.latestAssistant;
  const waiting = Boolean(state?.toolRequest || state?.question || (state?.approvals || []).length);

  if (state?.active) {
    events.push({ type: 'activity', label: state.activityText || 'Working' });
  }
  if (latest?.thought?.live) {
    events.push({ type: 'thinking', label: latest.thought.header || 'Thinking', detail: latest.thought.text || null });
  } else if (latest?.thought?.header) {
    events.push({ type: 'thought', label: latest.thought.header });
  }
  if (state?.toolRequest) {
    events.push({ type: 'terminal', label: state.toolRequest.title || 'Terminal command waiting', detail: state.toolRequest.command || null });
  }
  if (state?.question) events.push({ type: 'question', label: state.question.title || 'Waiting for answer' });
  for (const approval of state?.approvals || []) {
    events.push({ type: 'approval', label: approval.text || 'Waiting for approval' });
  }
  if (latest?.worked) events.push({ type: 'worked', label: latest.worked });
  if (!state?.active && !waiting && latest?.text) {
    events.push({ type: 'completed', label: 'Response ready', detail: latest.text });
  }
  return events;
}
function formatTimeline(state) {
  const icons = {
    activity: '⏳', thinking: '🧠', thought: '🧠', terminal: '🛠️',
    question: '❓', approval: '⚠️', worked: '⚙️', completed: '✅'
  };
  const events = buildTimeline(state);
  if (!events.length) return '📋 *Agent Timeline*\n\nNo visible agent activity yet.';
  const lines = events.map((event) => {
    let line = `${icons[event.type] || '-'} ${event.label}`;
    if (event.detail && event.type !== 'completed') line += `\n   ${String(event.detail).slice(0, 500)}`;
    if (event.detail && event.type === 'completed') {
      const preview = String(event.detail).replace(/\s+/g, ' ').trim().slice(0, 180);
      if (preview) line += `\n   ${preview}${String(event.detail).length > 180 ? '…' : ''}`;
    }
    return line;
  });
  return `📋 *Agent Timeline*\n\n${lines.join('\n↓\n')}`;
}

module.exports = { buildTimeline, formatTimeline };