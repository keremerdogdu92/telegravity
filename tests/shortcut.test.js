import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createDesktopShortcut } from '../scripts/create-shortcut.js';

describe('Desktop Shortcut Creator Script', () => {
  it('should create Launch_TeleGravity.bat in project root and Desktop', () => {
    createDesktopShortcut();

    const projectBat = path.resolve(__dirname, '../Launch_TeleGravity.bat');
    const desktopBat = path.join(os.homedir(), 'Desktop', 'TeleGravity_Başlat.bat');

    expect(fs.existsSync(projectBat)).toBe(true);
    expect(fs.existsSync(desktopBat)).toBe(true);

    const content = fs.readFileSync(projectBat, 'utf-8');
    expect(content).toContain('--remote-debugging-port=9222');
    expect(content).toContain('node src/index.js');
  });
});
