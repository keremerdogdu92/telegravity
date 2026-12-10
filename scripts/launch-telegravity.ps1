# scripts/launch-telegravity.ps1
# Starts Antigravity on CDP 9333 and TeleGravity exactly once.
$ErrorActionPreference = 'Stop'

$Repo = Split-Path -Parent $PSScriptRoot
$AntigravityExe = Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe'
$CdpUrl = 'http://127.0.0.1:9333/json/version'
$StateDir = Join-Path $Repo '.telegravity'
$LogDir = Join-Path $StateDir 'logs'
$PidFile = Join-Path $StateDir 'bot.pid'
$OutLog = Join-Path $LogDir 'bot.out.log'
$ErrLog = Join-Path $LogDir 'bot.err.log'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Test-Cdp {
  try {
    $null = Invoke-WebRequest -UseBasicParsing -Uri $CdpUrl -TimeoutSec 1
    return $true
  } catch { return $false }
}

function Test-TeleGravity {
  if (Test-Path $PidFile) {
    $savedPid = [int](Get-Content $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    $saved = Get-CimInstance Win32_Process -Filter "ProcessId=$savedPid" -ErrorAction SilentlyContinue
    if ($saved -and $saved.Name -eq 'node.exe' -and $saved.CommandLine -match 'src[\\/]index\.js') { return $true }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
  }
  $nodes = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
  $candidate = $nodes | Where-Object { $_.CommandLine -match '(^|\s|\")src[\\/]index\.js(\s|$|\")' } | Select-Object -First 1
  if ($candidate) {
    Set-Content -Path $PidFile -Value $candidate.ProcessId -Encoding ascii
    return $true
  }
  return $false
}

if (-not (Test-Path $AntigravityExe)) {
  throw "Antigravity not found: $AntigravityExe"
}

if (-not (Test-Cdp)) {
  $running = Get-Process Antigravity -ErrorAction SilentlyContinue
  if ($running) {
    $running | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $null = $_.CloseMainWindow() }
    Start-Sleep -Seconds 2
    Get-Process Antigravity -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 600
  }

  Start-Process -FilePath $AntigravityExe -ArgumentList '--remote-debugging-port=9333'
  $ready = $false
  1..30 | ForEach-Object {
    if (-not $ready) { Start-Sleep -Milliseconds 500; $ready = Test-Cdp }
  }
  if (-not $ready) { throw 'Antigravity started but CDP 9333 did not become ready.' }
}
if (-not (Test-TeleGravity)) {
  $envPath = Join-Path $Repo '.env'
  $autoUpdate = $true
  if (Test-Path $envPath) {
    $envRaw = Get-Content $envPath -Raw -ErrorAction SilentlyContinue
    if ($envRaw -match '(?m)^AUTO_UPDATE\s*=\s*false\s*$') { $autoUpdate = $false }
  }
  if ($autoUpdate -and (Get-Command git -ErrorAction SilentlyContinue)) {
    try {
      Push-Location $Repo
      $dirty = (git status --porcelain 2>$null)
      if (-not $dirty) {
        git pull --ff-only origin main 2>$null | Out-Null
      }
      Pop-Location
    } catch { try { Pop-Location } catch {} }
  }

  $node = (Get-Command node -ErrorAction Stop).Source
  $proc = Start-Process -FilePath $node `
    -ArgumentList 'src/index.js' `
    -WorkingDirectory $Repo `
    -WindowStyle Hidden `
    -RedirectStandardOutput $OutLog `
    -RedirectStandardError $ErrLog `
    -PassThru
  Set-Content -Path $PidFile -Value $proc.Id -Encoding ascii
  Start-Sleep -Milliseconds 900
}

if (-not (Test-TeleGravity)) {
  throw "TeleGravity bot could not be started. Check $ErrLog"
}

Write-Host 'TeleGravity ready: Antigravity 9333 + Telegram bot running.'
Start-Sleep -Milliseconds 700
