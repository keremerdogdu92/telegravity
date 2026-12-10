# TeleGravity

**Control Google Antigravity from Telegram without moving your development environment to the cloud.**

TeleGravity is a local-first, text-first control surface for Google Antigravity. Send prompts from your phone, stream visible agent progress and final responses, answer questions, handle approvals and terminal requests, switch projects/conversations, and keep using the normal Antigravity desktop UI at the same time.

> TeleGravity mirrors only state that Antigravity visibly exposes. It does not attempt to recover hidden model chain-of-thought.

[Türkçe README](README.tr.md) | [🤖 AI Agent Setup Guide (`AGENT_SETUP.md`)](AGENT_SETUP.md)

## 🤖 Install in 2 Minutes with Your AI Agent

Just paste this prompt into Google Antigravity (or any coding agent) and let it set up everything for you:

```text
Clone https://github.com/keremerdogdu92/telegravity and follow AGENT_SETUP.md step by step to set up TeleGravity on this computer. Ask me about optional features like the project-based Telegram Topic system and walk me through the Telegram steps.
```

> **Minimum setup needs only 2 values:** `TELEGRAM_BOT_TOKEN` and `ALLOWED_USER_ID`. Project Topics, Multi-PC, and Voice are all **optional**.

## Why TeleGravity?

- **Local-first:** the bridge connects to the Antigravity instance running on your machine through CDP.
- **Text-first:** real responses return to Telegram; screenshots are explicit via `/screen`.
- **Full interaction lifecycle:** prompts, streaming, visible thinking/activity, questions, approvals, terminal/tool requests and completion.
- **Workspace-aware:** one Telegram forum topic per Antigravity project, plus one shared `Standalone` topic for projectless conversations.
- **No hosted relay required:** Telegram is the transport; TeleGravity itself runs locally.
- **Verified UI actions:** navigation and interaction paths report failures instead of pretending a click succeeded.
- **Safe Agent Supervisor:** background conversations are inspected in bounded pages only while Antigravity is idle, then the original UI selection is restored.
- **Emergency controls:** pause/resume new Telegram prompts and stop the currently visible Antigravity execution from the phone.

## Current feature set

| Capability | Status |
|---|---|
| Text prompts + full code-block-safe responses (3800-char auto-split) | ✅ |
| Frozen process summary above final reply (plan + tools + duration) | ✅ |
| Busy-conversation guard (auto screenshot + Send / Queue / Cancel) | ✅ |
| Conversation switch confirmation + last message preview | ✅ |
| Dynamic `/model` switcher & `/usage` (live model quota + Context Window %) | ✅ |
| Photo & file attachments sent directly into Antigravity composer | ✅ |
| Safe auto-update (`AUTO_UPDATE=true` default) + `/update` command | ✅ |
| Questions, approvals, and terminal/tool Run / Skip | ✅ |
| Dynamic projects and conversations | ✅ |
| Optional project-scoped Telegram Forum Topics (+ `Standalone`) — *requires Antigravity sidebar in **Projects** view* | ✅ |
| Multi-PC support (1 Bot + 1 Forum Group per PC, zero VPN/port forwarding) | ✅ |
| Workspace / Agents / Inbox dashboards & Pause / Resume / Stop | ✅ |
| One-click Windows launcher & Desktop shortcut | ✅ |
| Optional voice input (Gemini free tier without `ffmpeg`, or OpenAI + `ffmpeg`) | ✅ Optional |
| macOS/Linux launcher | 🧪 Experimental |

## Architecture

```text
Telegram text / voice
        │
        ▼
Workspace topic context
        │
        ▼
Antigravity navigation + verified input
        │
        ▼
Persistent CDP session + state observer
        │
        ▼
Structured agent state
  ├─ activity / visible thinking
  ├─ questions / approvals
  ├─ terminal & tool requests
  └─ final response
        │
        ▼
Telegram streaming + dashboards
```

The CDP session is persistent and self-healing. A `MutationObserver` supplies event-driven state changes with a heartbeat/recovery path, while conversation-scoped identities prevent callbacks and message events from colliding across chats.

## Requirements

- **Node.js 22.12.0 or newer**
- Google Antigravity desktop application
- **Required (only 2 values):** `TELEGRAM_BOT_TOKEN` + `ALLOWED_USER_ID`
- **Optional:** Telegram Forum/Supergroup for project-based Topics (`TELEGRAM_FORUM_CHAT_ID`)
- **Optional:** Voice transcription via `GEMINI_API_KEY` (no `ffmpeg` needed) or `OPENAI_API_KEY` + `ffmpeg`

## Quick start

```bash
git clone https://github.com/keremerdogdu92/telegravity.git
cd telegravity
npm ci
npm run setup
```

The setup wizard verifies your Telegram bot and optional forum, writes `.env` without printing secrets, creates the launcher/desktop shortcut where supported, and runs the compatibility doctor. If `.env` already exists, setup refuses to overwrite it unless you explicitly run `npm run setup -- --overwrite`.

After setup, use the desktop shortcut or run:

```bash
npm start
```

## Configuration

```env
TELEGRAM_BOT_TOKEN=YOUR_TELEGRAM_BOT_TOKEN_HERE
ALLOWED_USER_ID=123456789
TELEGRAM_FORUM_CHAT_ID=-1001234567890
AUTO_APPROVE=false
CDP_HOST=127.0.0.1
CDP_PORT=9333
LANG=tr
OPENAI_API_KEY=
```

`TELEGRAM_BOT_TOKEN` and `ALLOWED_USER_ID` are required. `TELEGRAM_FORUM_CHAT_ID` enables project topics. `OPENAI_API_KEY` is only needed for voice transcription.

## One-click launch

### Windows

```powershell
npm run setup-shortcut
```

This creates a **TeleGravity** desktop shortcut. One click starts Antigravity with local CDP on port `9333`, starts the Telegram bot in the background, and avoids duplicate bot instances. You can continue using the Antigravity desktop UI normally.

### macOS / Linux

```bash
chmod +x scripts/launch-telegravity.sh
./scripts/launch-telegravity.sh
```
If Antigravity is installed somewhere non-standard, set `ANTIGRAVITY_EXE` before running the shell launcher. Windows currently has the most tested launcher flow.

## Telegram workspace model

TeleGravity deliberately does **not** create one Telegram topic per conversation.

```text
Antigravity project A → Telegram topic A
Antigravity project B → Telegram topic B
Projectless chats      → one shared Standalone topic
```

Inside a project topic:

- `/workspace` opens the control card.
- `/conversations` lists only conversations belonging to that project.
- `/new` opens a new conversation in that project.
- Selecting a conversation persists it as the topic's active conversation.
- A first message in a brand-new Antigravity conversation automatically binds the newly created conversation ID back to the Telegram topic.

`/agents` uses the **Agent Supervisor**: it scans conversations in bounded pages of five, mounts each conversation only while Antigravity is idle, snapshots normalized state, and restores the original UI selection. If an execution becomes active, scanning is deferred rather than disturbing the running task. `/inbox` collects visible questions, approvals, and tool requests that need attention.

## Commands

| Command | Purpose |
|---|---|
| `/workspace` | Topic control dashboard |
| `/projects` | Discover projects and visible conversations |
| `/conversations` | Conversations in the current topic scope |
| `/new` | Start a conversation in the current scope |
| `/agents` | Conversation/agent view + visible activity timeline |
| `/inbox` | Questions, approvals and tool requests |
| `/topics` | Synchronize Antigravity projects to Telegram topics |
| `/screen` | Explicit screenshot |
| `/model` | Model selector when detectable |
| `/terminal` | Visible terminal output when detectable |
| `/diff` | Visible diff when detectable |
| `/pause` | Pause acceptance of new Telegram prompts |
| `/resume` | Resume new Telegram prompts |
| `/stop` | Stop the currently visible Antigravity execution |
| `/status` | Connection/approval status |
| `/help` | Command help |

## Diagnostics

`npm run doctor` is the first troubleshooting command. It validates Telegram credentials without printing them, checks the forum configuration, verifies CDP reachability and the Antigravity renderer, then reports currently detectable UI capabilities.

```bash
npm run doctor
npm run check
npm test
npm audit --audit-level=high
npm run release-check
```

## Security model

- `.env` is ignored and should never be committed.
- Only `ALLOWED_USER_ID` is authorized to control the bot.
- Keep CDP on the local machine; do not intentionally expose port `9333` to untrusted networks.
- New installations default to `AUTO_APPROVE=false`.
- Terminal/tool actions are modeled separately from ordinary approval actions.
- TeleGravity does not require a hosted relay or access to your Git repository credentials.

See [SECURITY.md](SECURITY.md) for reporting guidance.

## Development

```bash
npm ci
npm run check
npm test
```

The test suite uses isolated fixtures/mocks and requires no Telegram or Antigravity credentials. Live integration work should also be checked with `npm run doctor` and a disposable conversation before merging.

See [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md), the [compatibility matrix](docs/COMPATIBILITY.md), and the [demo guide](docs/DEMO.md).

## Known limitations

- Antigravity is a UI-driven integration; upstream DOM changes can temporarily disable individual capabilities.
- Only the active/mounted Antigravity conversation exposes trustworthy live state. TeleGravity does not fabricate background-agent progress.
- Question, approval, terminal, plan and file-edit capabilities are reported only when their UI contracts are detectable.
- Voice transcription currently depends on an OpenAI API key and local `ffmpeg`.
- macOS/Linux launch automation is newer and less exercised than Windows.

## Roadmap

The v1 roadmap focuses on compatibility diagnostics, richer visible agent events, integration fixtures, and public release polish without expanding into hosted SaaS, generic IDE support, or a public web mirror.

## License

[MIT](LICENSE)
