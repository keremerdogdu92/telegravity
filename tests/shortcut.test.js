// tests/shortcut.test.js
// Verifies launcher generation without writing to the real Desktop or project root.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createDesktopShortcut } from '../scripts/create-shortcut.js';

describe('Desktop Shortcut Creator Script', () => {
  it('creates a project launcher that delegates to the hardened PowerShell launcher', () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'telegravity-shortcut-'));
    const result = createDesktopShortcut({ projectDir: tempRoot, skipDesktopShortcut: true });

    expect(fs.existsSync(result.projectBat)).toBe(true);
    const content = fs.readFileSync(result.projectBat, 'utf8');
    expect(content).toContain('scripts\\launch-telegravity.ps1');
    expect(content).not.toContain('--remote-debugging-port=9333');

    fs.rmSync(tempRoot, { recursive: true, force: true });
  });
});
