#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE="$ROOT/.telegravity"
LOGS="$STATE/logs"
PIDFILE="$STATE/bot.pid"
CDP_HOST="${CDP_HOST:-127.0.0.1}"
CDP_PORT="${CDP_PORT:-9333}"
mkdir -p "$LOGS"

cdp_ready() {
  node -e "const http=require('http');const r=http.get('http://${CDP_HOST}:${CDP_PORT}/json/version',x=>process.exit(x.statusCode===200?0:1));r.setTimeout(700,()=>{r.destroy();process.exit(1)});r.on('error',()=>process.exit(1));" >/dev/null 2>&1
}

if ! cdp_ready; then
  EXE="${ANTIGRAVITY_EXE:-}"
  if [[ -z "$EXE" && -x "/Applications/Antigravity.app/Contents/MacOS/Antigravity" ]]; then EXE="/Applications/Antigravity.app/Contents/MacOS/Antigravity"; fi
  if [[ -z "$EXE" ]] && command -v antigravity >/dev/null 2>&1; then EXE="$(command -v antigravity)"; fi
  if [[ -z "$EXE" ]]; then echo "Antigravity executable not found. Set ANTIGRAVITY_EXE." >&2; exit 1; fi
  nohup "$EXE" "--remote-debugging-port=${CDP_PORT}" >"$LOGS/antigravity.out.log" 2>"$LOGS/antigravity.err.log" &
  for _ in {1..30}; do cdp_ready && break; sleep 0.5; done
  cdp_ready || { echo "Antigravity started but CDP did not become ready." >&2; exit 1; }
fi
if [[ -f "$PIDFILE" ]]; then
  PID="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [[ -n "$PID" ]] && kill -0 "$PID" 2>/dev/null; then
    echo "TeleGravity ready: existing bot PID $PID, CDP ${CDP_HOST}:${CDP_PORT}."
    exit 0
  fi
  rm -f "$PIDFILE"
fi

cd "$ROOT"
nohup node src/index.js >"$LOGS/bot.out.log" 2>"$LOGS/bot.err.log" &
BOT_PID=$!
echo "$BOT_PID" > "$PIDFILE"
sleep 1
if ! kill -0 "$BOT_PID" 2>/dev/null; then
  echo "TeleGravity bot failed to start. See $LOGS/bot.err.log" >&2
  exit 1
fi

echo "TeleGravity ready: bot PID $BOT_PID, CDP ${CDP_HOST}:${CDP_PORT}."