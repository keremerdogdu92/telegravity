# Changelog

All notable TeleGravity changes will be documented here.

## Unreleased

## 1.0.0 - 2026-08-14

### Added
- Persistent self-healing CDP session management.
- Event-driven response lifecycle with Telegram streaming updates.
- Stable questions, approvals, and terminal/tool interactions.
- Dynamic Antigravity project and conversation discovery.
- Project-scoped Telegram topics plus a shared Standalone topic.
- Topic workspace dashboard, Agents view, and Attention Inbox.
- Voice input through the same response lifecycle.
- One-click Windows launcher and experimental macOS/Linux launcher.
- `npm run doctor` compatibility diagnostics.
- First-run `npm run setup` wizard with safe `.env` handling and Telegram/forum verification.
- Emergency `/pause`, `/resume`, and `/stop` controls.
- Safe paginated Agent Supervisor with execution-aware deferral and UI selection restore.
- Compatibility matrix, demo guide, and `npm run release-check` release gate.

### Changed
- Agent events and message identities are conversation-scoped.
- Visible agent activity is normalized into a semantic timeline.
- Long Telegram responses fall back to plain text if Markdown parsing fails.

### Security
- Added repository safety checks, MIT license, and vulnerability policy.
- Updated transitive `nanoid` to a non-vulnerable patch release.
