import { describe, it, expect, vi } from 'vitest';
import { registerCommands } from '../src/bot/commands.js';

describe('Bot Commands Registration', () => {
  it('should register my commands including terminal and diff commands', async () => {
    const mockBot = {
      setMyCommands: vi.fn().mockResolvedValue(true),
      onText: vi.fn(),
      sendMessage: vi.fn()
    };
    const mockConfig = { autoApprove: true, allowedUserId: '123' };

    registerCommands(mockBot, mockConfig);

    expect(mockBot.setMyCommands).toHaveBeenCalledTimes(1);
    const registered = mockBot.setMyCommands.mock.calls[0][0];
    const hasTerminal = registered.some(cmd => cmd.command === 'terminal');
    const hasDiff = registered.some(cmd => cmd.command === 'diff');

    expect(hasTerminal).toBe(true);
    expect(hasDiff).toBe(true);
  });

  it('should block unauthorized users from executing commands', () => {
    const handlers = {};
    const mockBot = {
      setMyCommands: vi.fn().mockResolvedValue(true),
      onText: vi.fn((regex, handler) => {
        // Capture the handler for each regex
        const key = regex.toString();
        handlers[key] = handler;
      }),
      sendMessage: vi.fn()
    };
    const mockConfig = { allowedUserId: '123', autoApprove: false };

    registerCommands(mockBot, mockConfig);

    // Find the /projects handler
    const projectsHandler = Object.entries(handlers).find(([key]) => key.includes('projects'));
    expect(projectsHandler).toBeDefined();

    // Simulate unauthorized user (id: 999) calling /projects
    const unauthorizedMsg = {
      chat: { id: 555 },
      from: { id: 999 },
      text: '/projects'
    };

    // Call the handler — it should silently return without sending project list
    projectsHandler[1](unauthorizedMsg);

    // sendMessage should NOT have been called (no project listing for unauthorized user)
    // If auth is missing, listProjects would call sendMessage
    expect(mockBot.sendMessage).not.toHaveBeenCalled();
  });
});
