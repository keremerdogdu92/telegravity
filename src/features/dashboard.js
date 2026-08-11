// src/features/dashboard.js
// Builds interactive Telegram dashboards for Antigravity conversations, attention events, and the active agent timeline.

const { withPage } = require('../engine/cdp');
const { discoverNavigation } = require('../engine/navigation');
const { extractAgentState } = require('../engine/state-extractor');
const { setInteraction } = require('../engine/interaction-registry');
const { formatTimeline } = require('./agent-timeline');
const { getTopicContext } = require('../engine/topics');

function stateIcon(status) {
  return ({ thinking: '\uD83E\uDDE0', waiting_question: '\u2753', waiting_tool: '\uD83D\uDEE0\uFE0F', waiting_approval: '\u26A0\uFE0F', idle: '\u2705', ready: '\u26AA' })[status] || '\u26AA';
}

function buildAgentsView(nav, state) {
  const conversations = nav?.conversations || [];
  if (!conversations.length) return { text: '\uD83E\uDD16 *Agents / Conversations*\n\nNo Antigravity conversations detected.', keyboard: [] };
  const lines = [];
  const keyboard = [];
  for (const item of conversations) {
    setInteraction(item.id, { type: 'conversation', ...item });
    const status = item.selected ? state.status : 'background';
    const suffix = item.selected ? status.replace('_', ' ') : 'background/not mounted';
    lines.push(`${item.selected ? stateIcon(status) : '\u26AB'} ${item.title} - ${suffix}`);
    keyboard.push([{ text: `${item.selected ? '\u2705 ' : ''}${item.title}`, callback_data: `nav:conversation:${item.id}` }]);
  }
  const text = `\uD83E\uDD16 *Agents / Conversations*\n\n${lines.join('\n')}\n\n${formatTimeline(state)}\n\n_Background conversations are listed without inventing unseen state._`;
  return { text, keyboard };
}

function buildInboxView(state) {
  const lines = [];
  const keyboard = [];
  if (state.question) {
    setInteraction(state.question.id, state.question);
    lines.push(`\u2753 Question: ${state.question.title}`);
    for (const option of state.question.options || []) {
      keyboard.push([{ text: option.text, callback_data: `question:${state.question.id}:${state.question.multi ? 'multi' : 'single'}:${option.index}` }]);
    }
    if (state.question.multi) keyboard.push([{ text: 'Submit', callback_data: `question:${state.question.id}:submit` }, { text: 'Skip', callback_data: `question:${state.question.id}:skip` }]);
  }
  if (state.toolRequest) {
    setInteraction(state.toolRequest.id, { type: 'tool', ...state.toolRequest });
    lines.push(`\uD83D\uDEE0\uFE0F Tool request: ${state.toolRequest.title}\n\`${state.toolRequest.command || 'Command unavailable'}\``);
    const row = [];
    if (state.toolRequest.canRun) row.push({ text: 'Run', callback_data: `tool:${state.toolRequest.id}:run` });
    if (state.toolRequest.canSkip) row.push({ text: 'Skip', callback_data: `tool:${state.toolRequest.id}:skip` });
    if (row.length) keyboard.push(row);
  }
  for (const approval of state.approvals || []) {
    lines.push(`\u26A0\uFE0F Approval: ${approval.text}`);
    keyboard.push([{ text: `Approve: ${approval.text}`, callback_data: `approval:${approval.id}` }]);
  }
  if (!lines.length) return { text: '\uD83D\uDCE5 *Attention Inbox*\n\n\u2705 Nothing currently needs your attention.', keyboard: [] };
  return { text: `\uD83D\uDCE5 *Attention Inbox*\n\n${lines.join('\n\n')}`, keyboard };
}

async function getDashboardSnapshot(config) {
  return withPage(config, async (page) => ({ navigation: await discoverNavigation(page), state: await extractAgentState(page) }));
}

async function showAgents(bot, chatId, config, options = {}) {
  const snapshot = await getDashboardSnapshot(config);
  if (snapshot.error) return bot.sendMessage(chatId, `Antigravity connection error: ${snapshot.error}`, options);
  const context = getTopicContext(options.message_thread_id);
  let navigation = snapshot.navigation;
  if (context?.type === 'project') navigation = { ...navigation, conversations: navigation.conversations.filter((item) => item.projectName === context.projectName) };
  else if (context?.type === 'standalone') navigation = { ...navigation, conversations: navigation.conversations.filter((item) => item.scope === 'standalone') };
  const view = buildAgentsView(navigation, snapshot.state);
  return bot.sendMessage(chatId, view.text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: view.keyboard }, ...options });
}

async function showInbox(bot, chatId, config, options = {}) {
  const snapshot = await getDashboardSnapshot(config);
  if (snapshot.error) return bot.sendMessage(chatId, `Antigravity connection error: ${snapshot.error}`, options);
  const view = buildInboxView(snapshot.state);
  return bot.sendMessage(chatId, view.text, { parse_mode: 'Markdown', reply_markup: { inline_keyboard: view.keyboard }, ...options });
}

function formatAgents(nav, state) { return buildAgentsView(nav, state).text; }
function formatInbox(state) { return buildInboxView(state).text; }

module.exports = { buildAgentsView, buildInboxView, formatAgents, formatInbox, getDashboardSnapshot, showAgents, showInbox };
