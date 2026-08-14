// src/features/topic-dashboard.js
// Builds the compact Telegram control card for a project or Standalone topic.

const { withPage } = require('../engine/cdp');
const { openProject, openConversation, discoverNavigation } = require('../engine/navigation');
const { extractAgentState } = require('../engine/state-extractor');
const { getTopicContext } = require('../engine/topics');
const { getControlState } = require('../engine/control-state');

function statusLabel(status) {
  return ({
    thinking: '🧠 Working',
    waiting_question: '❓ Needs answer',
    waiting_tool: '🛠️ Needs tool action',
    waiting_approval: '⚠️ Needs approval',
    idle: '✅ Ready',
    ready: '⚪ Ready'
  })[status] || '⚪ Unknown';
}

function buildTopicDashboard(context, state = null) {
  const controls = getControlState();
  const label = context?.type === 'project' ? `📁 ${context.projectName}` : '💬 Standalone';
  const active = context?.activeConversationTitle || 'Not selected';
  const stateText = context?.activeConversationId && state ? statusLabel(state.status) : '⚪ Select a conversation';
  return {
    text: `${label}\n\nActive conversation:\n${active}\n\nStatus: ${stateText}\nBridge: ${controls.paused ? 'Paused' : 'Accepting prompts'}`,
    keyboard: [
      [{ text: '💬 Conversations', callback_data: 'topic:conversations' }, { text: '➕ New', callback_data: 'topic:new' }],
      [{ text: '📥 Inbox', callback_data: 'topic:inbox' }, { text: '🤖 Agents', callback_data: 'topic:agents' }],
      [{ text: controls.paused ? 'Resume' : 'Pause', callback_data: controls.paused ? 'topic:control-resume' : 'topic:control-pause' }, { text: 'Stop', callback_data: 'topic:control-stop' }],
      [{ text: '🔄 Refresh', callback_data: 'topic:dashboard' }]
    ]
  };
}
async function getTopicDashboardSnapshot(config, context) {
  if (!context?.activeConversationId) return { state: null };
  return withPage(config, async (page) => {
    if (context.type === 'project') {
      const opened = await openProject(page, context.projectName);
      if (!opened?.ok) return opened;
    }
    const selected = await openConversation(page, context.activeConversationId);
    if (!selected?.ok) return selected;
    return { navigation: await discoverNavigation(page), state: await extractAgentState(page) };
  });
}

async function showTopicDashboard(bot, msg, config, editMessageId = null) {
  const threadId = msg.message_thread_id || msg.message?.message_thread_id;
  const chatId = msg.chat?.id || msg.message?.chat?.id;
  const context = getTopicContext(threadId);
  if (!context) {
    const text = 'This topic is not mapped to an Antigravity workspace. Run /topics first.';
    return bot.sendMessage(chatId, text, { message_thread_id: threadId });
  }
  const snapshot = await getTopicDashboardSnapshot(config, context);
  const view = buildTopicDashboard(context, snapshot?.state || null);
  const options = { reply_markup: { inline_keyboard: view.keyboard } };
  if (editMessageId) {
    return bot.editMessageText(view.text, { chat_id: chatId, message_id: editMessageId, ...options }).catch(() => null);
  }
  return bot.sendMessage(chatId, view.text, { message_thread_id: threadId, ...options });
}

module.exports = { buildTopicDashboard, getTopicDashboardSnapshot, showTopicDashboard, statusLabel };
