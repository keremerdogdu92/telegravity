import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncWorkspaceTopics, getTopicContext, setActiveConversation, setPendingNewConversation, getTopicForProject, getStandaloneTopic, topicMap, keyToTopicMap } from '../src/engine/topics.js';

beforeEach(() => { topicMap.clear(); keyToTopicMap.clear(); });

describe('Telegram workspace topics', () => {
  it('creates one topic per project plus one shared standalone topic', async () => {
    const bot = { createForumTopic: vi.fn()
      .mockResolvedValueOnce({ message_thread_id: 101 })
      .mockResolvedValueOnce({ message_thread_id: 102 })
      .mockResolvedValueOnce({ message_thread_id: 199 }) };
    await syncWorkspaceTopics(bot, { telegramForumChatId: '-1001' }, { projects: [{ name: 'Project Alpha' }, { name: 'Project Beta' }] });
    expect(bot.createForumTopic).toHaveBeenCalledTimes(3);
    expect(getTopicForProject('Project Alpha')).toBe('101');
    expect(getStandaloneTopic()).toBe('199');
  });

  it('stores the active conversation inside a topic context', () => {
    topicMap.set('55', { threadId: '55', key: 'project:Project Alpha', type: 'project', projectName: 'Project Alpha' });
    keyToTopicMap.set('project:Project Alpha', '55');
    setActiveConversation('55', { id: 'abc', title: 'Auth refactor' });
    expect(getTopicContext('55').activeConversationId).toBe('abc');
    expect(getTopicContext('55').projectName).toBe('Project Alpha');
  });

  it('clears pending-new after the first real conversation is bound', () => {
    topicMap.set('55', { threadId: '55', key: 'project:Project Alpha', type: 'project', projectName: 'Project Alpha' });
    keyToTopicMap.set('project:Project Alpha', '55');
    setPendingNewConversation('55', true);
    expect(getTopicContext('55').pendingNewConversation).toBe(true);
    setActiveConversation('55', { id: 'new-id', title: 'First prompt title' });
    expect(getTopicContext('55').pendingNewConversation).toBe(false);
    expect(getTopicContext('55').activeConversationId).toBe('new-id');
  });

  it('does not create topics when forum chat is not configured', async () => {
    const bot = { createForumTopic: vi.fn() };
    await syncWorkspaceTopics(bot, {}, { projects: [{ name: 'Project Alpha' }] });
    expect(bot.createForumTopic).not.toHaveBeenCalled();
  });
});