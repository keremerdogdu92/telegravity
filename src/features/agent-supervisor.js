// src/features/agent-supervisor.js
// On-demand supervisor: mounts visible conversations sequentially, snapshots state, then restores the original UI selection.
const { withPage } = require('../engine/cdp');
const { discoverNavigation, openConversation, openProject, openConversationHistory } = require('../engine/navigation');
const { extractAgentState } = require('../engine/state-extractor');

function filterScope(conversations, context) {
  if (context?.type === 'project') return conversations.filter((item) => item.projectName === context.projectName);
  if (context?.type === 'standalone') return conversations.filter((item) => item.scope === 'standalone');
  return conversations;
}

function attentionCount(state) {
  return (state?.question ? 1 : 0) + (state?.toolRequest ? 1 : 0) + (state?.approvals?.length || 0);
}

async function prepareScope(page, context) {
  if (context?.type === 'project') await openProject(page, context.projectName);
  else if (context?.type === 'standalone') await openConversationHistory(page).catch(() => null);
}

async function scanPage(page, context, deps = {}) {
  const discover = deps.discoverNavigation || discoverNavigation;
  const open = deps.openConversation || openConversation;
  const extract = deps.extractAgentState || extractAgentState;
  const delay = deps.delay || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  await (deps.prepareScope || prepareScope)(page, context);

  const initial = await discover(page);
  const original = initial.conversations?.find((item) => item.selected) || null;
  const scoped = filterScope(initial.conversations || [], context);
  const offset = Math.max(0, Number(deps.offset || 0));
  const batchSize = Math.max(1, Number(deps.maxConversations || 5));
  const targets = scoped.slice(offset, offset + batchSize);
  const agents = [];

  let originalState = null;
  if (original) {
    originalState = await extract(page);
    if (originalState?.active) {
      const inScope = targets.find((item) => item.id === original.id);
      if (inScope) agents.push({ ...inScope, selected: true, status: originalState.status, active: true, attention: attentionCount(originalState), state: originalState });
      return { agents, originalConversationId: original.id, scanned: agents.length, total: scoped.length, offset, batchSize, deferred: true, reason: 'ACTIVE_EXECUTION' };
    }
  }
  try {
    for (const item of targets) {
      if (!item.selected) {
        const opened = await open(page, item.id);
        if (!opened?.ok) {
          agents.push({ ...item, status: 'unavailable', attention: 0, error: opened?.code || 'OPEN_FAILED' });
          continue;
        }
        await delay(100);
      }
      const state = item.id === original?.id && originalState ? originalState : await extract(page);
      agents.push({
        ...item,
        selected: item.id === original?.id,
        status: state.status,
        active: state.active,
        attention: attentionCount(state),
        state
      });
    }
  } finally {
    if (original?.id) {
      await open(page, original.id).catch(() => null);
      await delay(60);
    }
  }

  return { agents, originalConversationId: original?.id || null, scanned: agents.length, total: scoped.length, offset, batchSize, hasMore: offset + agents.length < scoped.length };
}

async function scanAgents(config, context = null, deps = {}) {
  const runner = deps.withPage || withPage;
  return runner(config, async (page) => scanPage(page, context, deps));
}

module.exports = { filterScope, attentionCount, prepareScope, scanPage, scanAgents };
