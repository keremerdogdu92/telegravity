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
});
