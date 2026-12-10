import { describe, it, expect, vi } from 'vitest';
import { checkForUpdates, applyUpdate } from '../src/features/updater.js';

describe('TeleGravity Updater', () => {
  it('detects available commits on origin/main and clean worktree status', async () => {
    const run = vi.fn(async (_cmd, args) => {
      const joined = args.join(' ');
      if (joined.includes('fetch')) return '';
      if (joined.includes('rev-parse HEAD')) return 'aaaa111\n';
      if (joined.includes('rev-parse origin/main')) return 'bbbb222\n';
      if (joined.includes('rev-list --count')) return '2\n';
      if (joined.includes('status --porcelain')) return '';
      return '';
    });

    const status = await checkForUpdates('/repo', { run });
    expect(status).toMatchObject({
      ok: true,
      hasUpdate: true,
      behindCount: 2,
      localHash: 'aaaa111',
      remoteHash: 'bbbb222',
      dirty: false
    });
  });

  it('refuses to overwrite local uncommitted changes', async () => {
    const run = vi.fn(async (_cmd, args) => {
      const joined = args.join(' ');
      if (joined.includes('status --porcelain')) return ' M src/index.js\n';
      if (joined.includes('rev-parse HEAD')) return 'aaaa111\n';
      if (joined.includes('rev-parse origin/main')) return 'bbbb222\n';
      if (joined.includes('rev-list --count')) return '1\n';
      return '';
    });

    const res = await applyUpdate('/repo', { run });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('DIRTY_WORKTREE');
  });

  it('fast-forwards cleanly and runs npm ci when package-lock.json changes', async () => {
    const calls = [];
    const run = vi.fn(async (cmd, args) => {
      calls.push(`${cmd} ${args.join(' ')}`);
      const joined = args.join(' ');
      if (joined.includes('status --porcelain')) return '';
      if (joined.includes('rev-parse HEAD') && !calls.some((c) => c.includes('pull'))) return 'aaaa111\n';
      if (joined.includes('rev-parse HEAD')) return 'bbbb222\n';
      if (joined.includes('rev-parse origin/main')) return 'bbbb222\n';
      if (joined.includes('rev-list --count')) return '1\n';
      if (joined.includes('diff --name-only')) return 'package-lock.json\nsrc/index.js\n';
      return '';
    });

    const res = await applyUpdate('/repo', { run });
    expect(res.ok).toBe(true);
    expect(res.updated).toBe(true);
    expect(res.depsInstalled).toBe(true);
    expect(calls.some((c) => c.includes('pull --ff-only'))).toBe(true);
    expect(calls.some((c) => c.includes('npm') && c.includes('ci'))).toBe(true);
  });
});
