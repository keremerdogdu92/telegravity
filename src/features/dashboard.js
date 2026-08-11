// src/features/dashboard.js
// Builds on-demand Telegram dashboards for Antigravity conversations and pending human-attention events.

const { withPage } = require('../engine/cdp');
const { discoverNavigation } = require('../engine/navigation');
const { extractAgentState } = require('../engine/state-extractor');

function stateIcon(status) {
  return ({ thinking: '??', waiting_question: '??', waiting_tool: '??', waiting_approval: '??', idle: '?', ready: '?' })[status] || '?';
}

function formatAgents(nav, state) {
  const conversations = nav?.conversations || [];
  if (!conversations.length) return '?? *Agents / Conversations*\n\nNo Antigravity conversations detected.';
  const lines = conversations.map((item) => {
    const selected = item.selected;
    const status = selected ? state.status : 'background';
    const icon = selected ? stateIcon(status) : '?';
    const suffix = selected ? ` ? ${status.replace('_', ' ')}` : ' ? background/not mounted';
    return `${icon} ${item.title}${suffix}`;
  });
  return `?? *Agents / Conversations*\n\n${lines.join('\n')}\n\nActive conversation state is read live; background conversations are listed but not falsely inspected.`;
}

function formatInbox(state) {
  const items = [];
  if (state.question) items.push(`? Question: ${state.question.title}`);
  if (state.toolRequest) items.push(`?? Tool request: ${state.toolRequest.title}\n\`${state.toolRequest.command || 'Command details unavailable'}\``);
  for (const approval of state.approvals || []) items.push(`?? Approval: ${approval.text}`);
  if (!items.length) return '?? *Attention Inbox*\n\n? Nothing currently needs your attention.';
  return `?? *Attention Inbox*\n\n${items.join('\n\n')}`;
}

async function getDashboardSnapshot(config) {
  return withPage(config, async (page) => ({
    navigation: await discoverNavigation(page),
    state: await extractAgentState(page)
  }));
}

async function showAgents(bot, chatId, config, options = {}) {
  const snapshot = await getDashboardSnapshot(config);
  const text = snapshot.error ? `? Antigravity connection error: ${snapshot.error}` : formatAgents(snapshot.navigation, snapshot.state);
  return bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...options });
}

async function showInbox(bot, chatId, config, options = {}) {
  const snapshot = await getDashboardSnapshot(config);
  const text = snapshot.error ? `? Antigravity connection error: ${snapshot.error}` : formatInbox(snapshot.state);
  return bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...options });
}

module.exports = { formatAgents, formatInbox, getDashboardSnapshot, showAgents, showInbox };
