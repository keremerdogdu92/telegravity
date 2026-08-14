# Backward-compatible TeleGravity launcher wrapper.
# The canonical launcher is scripts/launch-telegravity.ps1.

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$Launcher = Join-Path $ScriptDir 'scripts\launch-telegravity.ps1'

if (-not (Test-Path $Launcher)) {
    throw "TeleGravity launcher not found: $Launcher"
}

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Launcher
exit $LASTEXITCODE
