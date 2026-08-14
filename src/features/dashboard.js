// src/features/dashboard.js
// Topic-aware Telegram dashboards for visible Antigravity conversations and attention events.

const { withPage } = require('../engine/cdp');
const { discoverNavigation } = require('../engine/navigation');
const { extractAgentState } = require('../engine/state-extractor');
const { setInteraction } = require('../engine/interaction-registry');
const { formatTimeline } = require('./agent-timeline');
const { getTopicContext } = require('../engine/topics');
const { scanAgents } = require('./agent-supervisor');

function stateIcon(status) {
  return ({ thinking: '🧠', waiting_question: '❓', waiting_tool: '🛠️', waiting_approval: '⚠️', idle: '✅', ready: '⚪' })[status] || '⚪';
}

function scopeLabel(context) {
  if (context?.type === 'project') return `📁 ${context.projectName}`;
  if (context?.type === 'standalone') return '💬 Standalone';
  return '🌐 All visible conversations';
}

function buildAgentsView(nav, state, context = null) {
  const conversations = nav?.conversations || [];
  const selected = conversations.filter((item) => item.selected).length;
  const background = Math.max(0, conversations.length - selected);
  const header = `🤖 *Agents / Conversations*\n${scopeLabel(context)}\n\n${conversations.length} visible · ${selected} active · ${background} background`;
  const keyboard = [];
  if (!conversations.length) {
    keyboard.push([{ text: '🔄 Refresh', callback_data: 'topic:agents-refresh' }, { text: '⬅️ Workspace', callback_data: 'topic:dashboard' }]);
    return { text: `${header}\n\nNo conversations detected in this scope.`, keyboard };
  }

  const lines = [];
  for (const item of conversations) {
    setInteraction(item.id, { type: 'conversation', ...item });
    const status = item.selected ? state.status : 'background';
    const suffix = item.selected ? status.replace('_', ' ') : 'background / not mounted';
    lines.push(`${item.selected ? stateIcon(status) : '⚫'} ${item.title} — ${suffix}`);
    keyboard.push([{ text: `${item.selected ? '✅ ' : ''}${item.title}`, callback_data: `nav:conversation:${item.id}` }]);
  }
  keyboard.push([{ text: '🔄 Refresh', callback_data: 'topic:agents-refresh' }, { text: '⬅️ Workspace', callback_data: 'topic:dashboard' }]);
  return { text: `${header}\n\n${lines.join('\n')}\n\n${formatTimeline(state)}`, keyboard };
}
function buildSupervisedAgentsView(scan, context = null) {
  const agents = scan?.agents || [];
  const attention = agents.reduce((sum, item) => sum + (item.attention || 0), 0);
  const working = agents.filter((item) => item.active || item.status === 'thinking').length;
  const deferred = scan?.deferred ? ' | scan deferred while an execution is active' : '';
  const startIndex = agents.length ? (scan.offset || 0) + 1 : 0;
  const endIndex = (scan.offset || 0) + agents.length;
  const range = scan?.total ? ` | ${startIndex}-${endIndex} of ${scan.total}` : '';
  const header = `*Agent Supervisor*\n${scopeLabel(context)}\n\n${agents.length} scanned${range} | ${working} working | ${attention} need attention${deferred}`;
  const keyboard = [];

  if (!agents.length) {
    keyboard.push([{ text: 'Scan again', callback_data: `topic:agents-page:${scan?.offset || 0}` }, { text: 'Workspace', callback_data: 'topic:dashboard' }]);
    return { text: `${header}\n\nNo conversations detected in this scope.`, keyboard };
  }

  const lines = agents.map((item) => {
    setInteraction(item.id, { type: 'conversation', ...item });
    const suffix = item.attention ? ` | ${item.attention} attention` : '';
    keyboard.push([{ text: `${stateIcon(item.status)} ${item.title}`, callback_data: `nav:conversation:${item.id}` }]);
    return `${stateIcon(item.status)} ${item.title} - ${String(item.status || 'unknown').replace('_', ' ')}${suffix}`;
  });

  const pager = [];
  const batchSize = scan?.batchSize || 5;
  const offset = scan?.offset || 0;
  if (offset > 0) pager.push({ text: 'Prev', callback_data: `topic:agents-page:${Math.max(0, offset - batchSize)}` });
  pager.push({ text: 'Scan again', callback_data: `topic:agents-page:${offset}` });
  if (scan?.hasMore) pager.push({ text: 'Next', callback_data: `topic:agents-page:${offset + batchSize}` });
  keyboard.push(pager);
  keyboard.push([{ text: 'Workspace', callback_data: 'topic:dashboard' }]);
  return { text: `${header}\n\n${lines.join('\n')}\n\n_UI selection restored after scan._`, keyboard };
}

function buildInboxView(state, context = null) {
  const lines = [];
  const keyboard = [];
  const questionCount = state.question ? 1 : 0;
  const toolCount = state.toolRequest ? 1 : 0;
  const approvalCount = (state.approvals || []).length;
  const total = questionCount + toolCount + approvalCount;
  const header = `📥 *Attention Inbox*\n${scopeLabel(context)}\n\n${total} pending · ${questionCount} question · ${toolCount} tool · ${approvalCount} approval`;

  if (state.question) {
    setInteraction(state.question.id, state.question);
    lines.push(`❓ Question: ${state.question.title}`);
    for (const option of state.question.options || []) {
      keyboard.push([{ text: option.text, callback_data: `question:${state.question.id}:${state.question.multi ? 'multi' : 'single'}:${option.index}` }]);
    }
    if (state.question.multi) keyboard.push([{ text: 'Submit', callback_data: `question:${state.question.id}:submit` }, { text: 'Skip', callback_data: `question:${state.question.id}:skip` }]);
  }
  if (state.toolRequest) {
    setInteraction(state.toolRequest.id, { type: 'tool', ...state.toolRequest });
    lines.push(`🛠️ Tool request: ${state.toolRequest.title}\n\`${state.toolRequest.command || 'Command unavailable'}\``);
    const row = [];
    if (state.toolRequest.canRun) row.push({ text: 'Run', callback_data: `tool:${state.toolRequest.id}:run` });
    if (state.toolRequest.canSkip) row.push({ text: 'Skip', callback_data: `tool:${state.toolRequest.id}:skip` });
    if (row.length) keyboard.push(row);
  }
  for (const approval of state.approvals || []) {
    lines.push(`⚠️ Approval: ${approval.text}`);
    keyboard.push([{ text: `Approve: ${approval.text}`, callback_data: `approval:${approval.id}` }]);
  }
  keyboard.push([{ text: '🔄 Refresh', callback_data: 'topic:inbox-refresh' }, { text: '⬅️ Workspace', callback_data: 'topic:dashboard' }]);
  return { text: total ? `${header}\n\n${lines.join('\n\n')}` : `${header}\n\n✅ Nothing currently needs your attention.`, keyboard };
}
async function getDashboardSnapshot(config) {
  return withPage(config, async (page) => ({ navigation: await discoverNavigation(page), state: await extractAgentState(page) }));
}

async function showAgents(bot, chatId, config, options = {}, editMessageId = null) {
  const { supervisorOffset = 0, ...telegramOptions } = options;
  const context = getTopicContext(telegramOptions.message_thread_id);
  const scan = await scanAgents(config, context, { offset: supervisorOffset, maxConversations: 5 });
  if (scan?.error) return bot.sendMessage(chatId, `Antigravity connection error: ${scan.error}`, telegramOptions);
  const view = buildSupervisedAgentsView(scan, context);
  const payload = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: view.keyboard }, ...telegramOptions };
  if (editMessageId) return bot.editMessageText(view.text, { chat_id: chatId, message_id: editMessageId, ...payload }).catch(() => null);
  return bot.sendMessage(chatId, view.text, payload);
}

async function showInbox(bot, chatId, config, options = {}, editMessageId = null) {
  const snapshot = await getDashboardSnapshot(config);
  if (snapshot.error) return bot.sendMessage(chatId, `Antigravity connection error: ${snapshot.error}`, options);
  const context = getTopicContext(options.message_thread_id);
  const view = buildInboxView(snapshot.state, context);
  const payload = { parse_mode: 'Markdown', reply_markup: { inline_keyboard: view.keyboard }, ...options };
  if (editMessageId) return bot.editMessageText(view.text, { chat_id: chatId, message_id: editMessageId, ...payload }).catch(() => null);
  return bot.sendMessage(chatId, view.text, payload);
}

function formatAgents(nav, state) { return buildAgentsView(nav, state).text; }
function formatInbox(state) { return buildInboxView(state).text; }

module.exports = { buildAgentsView, buildSupervisedAgentsView, buildInboxView, formatAgents, formatInbox, getDashboardSnapshot, showAgents, showInbox };