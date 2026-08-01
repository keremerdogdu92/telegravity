@echo off
title TeleGravity Launcher
chcp 65001 > nul

echo Launching TeleGravity and Antigravity IDE...

set "ANTIGRAVITY_EXE=C:\Users\USER\AppData\Local\Programs\Antigravity\Antigravity.exe"
set "BOT_DIR=c:\Users\kerem\.gemini\antigravity\scratch\antigravity_telegram_bot"

taskkill /IM Antigravity.exe /F >nul 2>&1
timeout /t 1 /nobreak >nul

echo Starting Antigravity IDE (Port 9222)...
start "" "%ANTIGRAVITY_EXE%" --remote-debugging-port=9222

timeout /t 3 /nobreak >nul

echo Starting TeleGravity Bot...
cd /d "%BOT_DIR%"
node src/index.js

pause
