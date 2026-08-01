@echo off
title TeleGravity Launch Center
chcp 65001 > nul

echo ===================================================
echo 🚀 TeleGravity & Antigravity IDE Başlatılıyor...
echo ===================================================

set "ANTIGRAVITY_EXE=%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe"
set "BOT_DIR=C:\Users\USER\.gemini\antigravity\scratch\antigravity_telegram_bot"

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
