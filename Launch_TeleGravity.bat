@echo off
chcp 65001 >nul
set "BOT_DIR=%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%BOT_DIR%scripts\launch-telegravity.ps1"
if errorlevel 1 (
  echo.
  echo TeleGravity could not be started.
  pause
)
