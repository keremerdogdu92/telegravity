import { describe, it, expect, vi } from 'vitest';
import { syncProjectTopics, getProjectForTopic } from '../src/engine/topics.js';

describe('Telegram Forum Topics Engine', () => {
  it('should create forum topics for projects if not already created', async () => {
    const mockBot = {
      createForumTopic: vi.fn().mockResolvedValue({ message_thread_id: 999 })
    };

    const mockConfig = {
      telegramForumChatId: '-100123456789'
    };

    const mockProjects = [
      { name: 'Fisora' },
      { name: 'Medikal-Production' }
    ];

    const topicMap = await syncProjectTopics(mockBot, mockConfig, mockProjects);

    expect(mockBot.createForumTopic).toHaveBeenCalledTimes(2);
    expect(getProjectForTopic(999)).toBeDefined();
  });

  it('should return undefined when telegramForumChatId is missing', async () => {
    const { syncProjectTopics } = await import('../src/engine/topics.js');
    const mockBot = { createForumTopic: vi.fn() };
    const mockConfig = { telegramForumChatId: '' };

    await syncProjectTopics(mockBot, mockConfig, [{ name: 'ProjectX' }]);
    expect(mockBot.createForumTopic).not.toHaveBeenCalled();
  });

  it('should resolve topic thread id by project name using getTopicForProject', async () => {
    const { syncProjectTopics, getTopicForProject } = await import('../src/engine/topics.js');
    const mockBot = {
      createForumTopic: vi.fn().mockResolvedValue({ message_thread_id: 888 })
    };
    const mockConfig = { telegramForumChatId: '-100999' };

    await syncProjectTopics(mockBot, mockConfig, [{ name: 'AlphaProject' }]);
    const threadId = getTopicForProject('AlphaProject');
    expect(threadId).toBe(888);
  });
});
