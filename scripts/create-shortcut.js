// scripts/create-shortcut.js
// Creates the project launcher and a Windows desktop shortcut without hardcoded user paths.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

function launcherBatContent() {
  return `@echo off\r\nchcp 65001 >nul\r\nset "BOT_DIR=%~dp0"\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File "%BOT_DIR%scripts\\launch-telegravity.ps1"\r\nif errorlevel 1 (\r\n  echo.\r\n  echo TeleGravity could not be started.\r\n  pause\r\n)\r\n`;
}

function createWindowsLink(linkPath, targetPath, workingDirectory, iconPath) {
  const script = [
    '$ws = New-Object -ComObject WScript.Shell',
    '$sc = $ws.CreateShortcut($env:TG_LINK)',
    '$sc.TargetPath = $env:TG_TARGET',
    '$sc.WorkingDirectory = $env:TG_WORKDIR',
    '$sc.IconLocation = $env:TG_ICON + ",0"',
    '$sc.Description = "Start Antigravity with TeleGravity Telegram bridge"',
    '$sc.Save()'
  ].join('; ');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
    stdio: 'ignore',
    env: {
      ...process.env,
      TG_LINK: linkPath,
      TG_TARGET: targetPath,
      TG_WORKDIR: workingDirectory,
      TG_ICON: iconPath
    }
  });
}

function createDesktopShortcut(options = {}) {
  const projectDir = options.projectDir || path.resolve(__dirname, '..');
  const desktopPath = options.desktopPath || path.join(os.homedir(), 'Desktop');
  const projectBat = path.join(projectDir, 'Launch_TeleGravity.bat');
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(projectBat, launcherBatContent(), 'utf8');

  if (options.skipDesktopShortcut) return { projectBat, desktopShortcut: null };
  if (process.platform !== 'win32' || !fs.existsSync(desktopPath)) return { projectBat, desktopShortcut: null };

  const linkPath = path.join(desktopPath, 'TeleGravity.lnk');
  const iconPath = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'Antigravity.exe');
  createWindowsLink(linkPath, projectBat, projectDir, iconPath);
  console.log(`Desktop shortcut created: ${linkPath}`);
  return { projectBat, desktopShortcut: linkPath };
}

if (require.main === module) createDesktopShortcut();

module.exports = { createDesktopShortcut, launcherBatContent };
