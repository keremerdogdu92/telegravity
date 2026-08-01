const fs = require('fs');
const path = require('path');
const os = require('os');

function createDesktopShortcut() {
  const desktopPath = path.join(os.homedir(), 'Desktop');
  const projectDir = path.resolve(__dirname, '..');
  const targetBatInProject = path.join(projectDir, 'Launch_TeleGravity.bat');
  const targetBatOnDesktop = path.join(desktopPath, 'TeleGravity_Başlat.bat');

  const batContent = `@echo off
title TeleGravity Launcher
chcp 65001 > nul

echo Launching TeleGravity and Antigravity IDE...

set "ANTIGRAVITY_EXE=C:\\Users\\USER\\AppData\\Local\\Programs\\Antigravity\\Antigravity.exe"
set "BOT_DIR=c:\\Users\\kerem\\.gemini\\antigravity\\scratch\\antigravity_telegram_bot"

taskkill /IM Antigravity.exe /F >nul 2>&1
timeout /t 1 /nobreak >nul

echo Starting Antigravity IDE (Port 9222)...
start "" "%ANTIGRAVITY_EXE%" --remote-debugging-port=9222

timeout /t 3 /nobreak >nul

echo Starting TeleGravity Bot...
cd /d "%BOT_DIR%"
node src/index.js

pause
`;

  // Proje içine yaz
  fs.writeFileSync(targetBatInProject, batContent, 'utf-8');

  // Masaüstüne kopyala (eğer masaüstü dizini varsa)
  if (fs.existsSync(desktopPath)) {
    fs.writeFileSync(targetBatOnDesktop, batContent, 'utf-8');
    console.log(`✅ Masaüstü kısayolu oluşturuldu: ${targetBatOnDesktop}`);
  } else {
    console.log(`✅ Proje kısayolu oluşturuldu: ${targetBatInProject}`);
  }
}

if (require.main === module) {
  createDesktopShortcut();
}

module.exports = { createDesktopShortcut };
