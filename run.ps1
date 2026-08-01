# Antigravity Telegram Bot Çalıştırma Betiği
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$VenvPython = Join-Path $ScriptDir "venv\Scripts\python.exe"
$BotScript = Join-Path $ScriptDir "bot.py"

if (-not (Test-Path $VenvPython)) {
    Write-Host "Virtual environment bulunamadı. Sistem varsayılan Python kullanılıyor..." -ForegroundColor Yellow
    $VenvPython = "python"
}

Write-Host "Starting Antigravity Telegram Bot..." -ForegroundColor Green
& $VenvPython $BotScript
