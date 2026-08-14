import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { renderEnv, runSetup } from '../scripts/setup.js';

function tempRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'telegravity-setup-'));
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  return root;
}

const answers = {
  token: '123456:secret-token',
  allowedUserId: '123456789',
  forumChatId: '-1001234567890',
  autoApprove: false,
  cdpHost: '127.0.0.1',
  cdpPort: '9333',
  lang: 'tr',
  openaiApiKey: ''
};

describe('first-run setup', () => {
  it('renders the current TeleGravity environment contract', () => {
    const env = renderEnv(answers);
    expect(env).toContain('CDP_PORT=9333');
    expect(env).toContain('AUTO_APPROVE=false');
    expect(env).toContain('TELEGRAM_FORUM_CHAT_ID=-1001234567890');
  });
  it('creates .env without leaking secrets and runs setup hooks', async () => {
    const root = tempRoot();
    const logs = [];
    const validateTelegram = vi.fn().mockResolvedValue({ botUsername: 'telegravity_test', forum: true });
    const createShortcut = vi.fn().mockReturnValue({ desktopShortcut: 'TeleGravity.lnk' });
    const doctor = vi.fn().mockReturnValue({ status: 0 });

    await runSetup({
      root,
      collect: async () => ({ ...answers }),
      validateTelegram,
      createShortcut,
      doctor,
      log: (line) => logs.push(line)
    });

    const env = fs.readFileSync(path.join(root, '.env'), 'utf8');
    expect(env).toContain('TELEGRAM_BOT_TOKEN=123456:secret-token');
    expect(logs.join('\n')).not.toContain('secret-token');
    expect(validateTelegram).toHaveBeenCalledTimes(1);
    expect(createShortcut).toHaveBeenCalledTimes(1);
    expect(doctor).toHaveBeenCalledTimes(1);
    fs.rmSync(root, { recursive: true, force: true });
  });
  it('refuses to overwrite an existing .env unless explicitly requested', async () => {
    const root = tempRoot();
    fs.writeFileSync(path.join(root, '.env'), 'EXISTING=true\n', 'utf8');
    await expect(runSetup({
      root,
      collect: async () => ({ ...answers }),
      validateTelegram: vi.fn(),
      installShortcut: false,
      runDoctor: false
    })).rejects.toThrow('.env already exists');
    expect(fs.readFileSync(path.join(root, '.env'), 'utf8')).toBe('EXISTING=true\n');
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('rejects newline injection in environment values', () => {
    expect(() => renderEnv({ ...answers, allowedUserId: '123\nEVIL=true' })).toThrow('invalid newline');
  });
});
