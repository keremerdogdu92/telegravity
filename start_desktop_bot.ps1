# Antigravity Masaüstü Uygulamasını Uzaktan Kumanda Portuyla Başlat ve TeleGravity Botunu Bağla

$AntigravityExe = "C:\Users\USER\AppData\Local\Programs\Antigravity\Antigravity.exe"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition

Write-Host "1. Antigravity Masaüstü Uygulaması kontrol ediliyor..." -ForegroundColor Cyan

$running = Get-Process -Name "*antigravity*" -ErrorAction SilentlyContinue
if ($running) {
    Write-Host "Bulundu: Antigravity açık. Uzaktan kumanda modunun etkinleşmesi için uygulamayı kapatıp uzaktan kumanda portuyla başlatıyoruz..." -ForegroundColor Yellow
    Stop-Process -Name "Antigravity" -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
}

Write-Host "2. Antigravity Masaüstü Uygulaması (port 9222) başlatılıyor..." -ForegroundColor Green
Start-Process -FilePath $AntigravityExe -ArgumentList "--remote-debugging-port=9222"

Start-Sleep -Seconds 3

Write-Host "3. TeleGravity Telegram Masaüstü Köprüsü (src/index.js) başlatılıyor..." -ForegroundColor Green
Set-Location $ScriptDir
node src/index.js
