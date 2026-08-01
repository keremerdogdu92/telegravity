const fs = require('fs');
const path = require('path');
const os = require('os');

function createDesktopShortcut() {
  const desktopPath = path.join(os.homedir(), 'Desktop');
  const projectDir = path.resolve(__dirname, '..');
  const targetBatInProject = path.join(projectDir, 'Launch_TeleGravity.bat');
  const targetBatOnDesktop = path.join(desktopPath, 'TeleGravity_Başlat.bat');

  const batContent = `@echo off
title TeleGravity Launch Center
chcp 65001 > nul

echo ===================================================
echo 🚀 TeleGravity & Antigravity IDE Başlatılıyor...
echo ===================================================

set "ANTIGRAVITY_EXE=%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe"
set "BOT_DIR=${projectDir}"

:: 1. Antigravity çalışıyorsa kapatıp uzaktan kumanda portuyla başlat
taskkill /IM Antigravity.exe /F >nul 2>&1
timeout /t 1 /nobreak >nul

echo 1. Antigravity IDE (Port 9222) başlatılıyor...
start "" "%ANTIGRAVITY_EXE%" --remote-debugging-port=9222

timeout /t 3 /nobreak >nul

echo 2. TeleGravity Telegram Botu başlatılıyor...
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
