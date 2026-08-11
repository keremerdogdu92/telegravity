const fs = require('fs');
const path = require('path');
const os = require('os');

const STATE_DIR = process.env.VITEST ? path.join(os.tmpdir(), 'telegravity-vitest', String(process.pid)) : path.join(__dirname, '../../.telegravity');
const STATE_FILE = path.join(STATE_DIR, 'topics.json');
const STANDALONE_KEY = '__standalone__';

const topicMap = new Map();
const keyToTopicMap = new Map();

function topicKeyForProject(projectName) { return `project:${projectName}`; }
function loadTopicState() {
  topicMap.clear(); keyToTopicMap.clear();
  try {
    const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    for (const item of saved.topics || []) {
      topicMap.set(String(item.threadId), item);
      keyToTopicMap.set(item.key, String(item.threadId));
    }
  } catch (_) {}
  return topicMap;
}

function saveTopicState() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify({ version: 1, topics: [...topicMap.values()] }, null, 2));
}

function registerTopic(threadId, context) {
  const id = String(threadId);
  const value = { ...context, threadId: id };
  topicMap.set(id, value); keyToTopicMap.set(value.key, id); saveTopicState();
  return value;
}
async function ensureTopic(bot, config, key, name, context) {
  const existing = keyToTopicMap.get(key);
  if (existing) return topicMap.get(existing);
  const created = await bot.createForumTopic(config.telegramForumChatId, name);
  if (!created?.message_thread_id) return null;
  return registerTopic(created.message_thread_id, { key, ...context });
}

async function syncWorkspaceTopics(bot, config, navigation = {}) {
  if (!config.telegramForumChatId) return topicMap;
  for (const project of navigation.projects || []) {
    await ensureTopic(bot, config, topicKeyForProject(project.name), `📁 ${project.name}`, {
      type: 'project', projectName: project.name, activeConversationId: null
    });
  }
  await ensureTopic(bot, config, STANDALONE_KEY, '💬 Standalone', {
    type: 'standalone', projectName: null, activeConversationId: null
  });
  return topicMap;
}

function getTopicContext(threadId) {
  if (!threadId) return null;
  if (!topicMap.size) loadTopicState();
  return topicMap.get(String(threadId)) || null;
}

function setActiveConversation(threadId, conversation) {
  const context = getTopicContext(threadId);
  if (!context) return null;
  return registerTopic(threadId, { ...context, activeConversationId: conversation?.id || null, activeConversationTitle: conversation?.title || null, pendingNewConversation: false });
}

function setPendingNewConversation(threadId, pending = true) {
  const context = getTopicContext(threadId);
  if (!context) return null;
  return registerTopic(threadId, { ...context, activeConversationId: null, activeConversationTitle: null, pendingNewConversation: Boolean(pending) });
}

function getTopicForProject(projectName) { if (!topicMap.size) loadTopicState(); return keyToTopicMap.get(topicKeyForProject(projectName)); }
function getStandaloneTopic() { if (!topicMap.size) loadTopicState(); return keyToTopicMap.get(STANDALONE_KEY); }
function getProjectForTopic(threadId) { const context = getTopicContext(threadId); return context?.type === 'project' ? context.projectName : null; }

loadTopicState();
module.exports = { syncWorkspaceTopics, getTopicContext, setActiveConversation, setPendingNewConversation, getTopicForProject, getStandaloneTopic, getProjectForTopic, topicMap, keyToTopicMap, STANDALONE_KEY };



