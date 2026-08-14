# TeleGravity Compatibility Matrix

This document describes what is actively validated for the current `v1.0.0-rc.1` line and what remains capability-gated by Antigravity's UI.

## Runtime validation

| Area | Status | Validation |
|---|---|---|
| Node.js 22 | Supported | GitHub Actions |
| Node.js 24 | Supported | GitHub Actions |
| Windows launcher | Supported | Live one-click smoke test |
| macOS/Linux launcher | Experimental | Shell syntax checked in CI |
| Telegram Bot API | Supported | `getMe` in `npm run doctor` |
| Telegram forum topics | Supported | `getChat` + live topic mapping |
| Local CDP `127.0.0.1:9333` | Supported | Live doctor + launcher smoke |
| Repository audit | Supported | `npm audit --audit-level=high` |

## Antigravity feature compatibility

| Capability | Status |
|---|---|
| Verified text input | Supported |
| Streamed/final responses | Supported |
| Visible thinking/activity | Supported when exposed by the UI |
| Projects + stable conversation IDs | Supported |
| Questions | Supported when the interaction UI is mounted |
| Approvals | Supported when the interaction UI is mounted |
| Terminal/tool Run + Skip | Supported |
| Voice input | Optional: ffmpeg + OpenAI transcription key |
| File-edit / structured plan UI | Capability-gated |
## Agent Supervisor behavior

Antigravity currently exposes one active conversation webview at a time. TeleGravity does not pretend otherwise.

The Agent Supervisor therefore:

- scans conversations in bounded pages of five,
- mounts them sequentially only when Antigravity is idle,
- snapshots normalized state (`ready`, `thinking`, `question`, `tool`, `approval`, etc.),
- restores the user's original conversation after every scan,
- defers scanning if an execution becomes active,
- never claims a background conversation was inspected when it was not mounted.

## Known constraints

- TeleGravity depends on visible Antigravity DOM contracts; a future Antigravity build can require selector updates.
- Some capability checks show `NO` when that UI is not currently mounted. This is not always a compatibility failure.
- Only one Telegram polling instance should run for a bot token. The Windows launcher prevents duplicate local instances.
- TeleGravity is intentionally local-first and does not include a hosted relay or remote desktop service.
- `AUTO_APPROVE=true` should be used only when the user accepts the corresponding execution risk.

Run `npm run doctor` for the live machine report and `npm run release-check` for the complete local release gate.
