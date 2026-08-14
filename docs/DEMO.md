# TeleGravity Demo Guide

This is the recommended public demo flow for `v1.0.0-rc.1`. It is designed to show real product behavior without exposing credentials, private source code, or hidden model reasoning.

## Before recording

- Use a disposable or public demo project/conversation.
- Confirm no tokens, API keys, customer data, private paths, or confidential diffs are visible.
- Run `npm run release-check` first.
- Start from the TeleGravity desktop shortcut so the one-click path is visible.
- Keep `AUTO_APPROVE=false` for the demo so approval UX can be shown explicitly.

## 60-90 second hero demo

1. Double-click **TeleGravity** on the desktop.
2. Show Antigravity open normally and Telegram open on the phone.
3. Open a project Telegram topic and run `/workspace`.
4. Tap **New** and send a short safe prompt.
5. Show the Telegram message updating with visible activity/streaming.
6. Trigger or use a prepared safe question/tool interaction and answer it from Telegram.
7. Show the final Antigravity response arriving in the same topic.
8. Open **Agents** and show a five-conversation supervisor page.
9. Tap **Next** to demonstrate bounded supervisor scanning and UI restore.
10. Show **Pause / Resume** from the workspace card.
11. End with desktop Antigravity still usable normally.
## What the demo should prove

The viewer should understand these points without narration-heavy explanation:

- TeleGravity is **not** a remote desktop stream.
- The developer's Antigravity session stays local on their computer.
- Telegram becomes a structured control surface for the same session.
- Project topics preserve workspace context.
- Questions, approvals and tool requests are actionable from the phone.
- The Agent Supervisor does not fake concurrent background visibility; it safely scans bounded conversation pages and restores the original UI selection.
- Emergency controls provide a clear mobile escape hatch.

## Avoid in the hero demo

- Raw `.env` files or Telegram bot configuration.
- Customer/project names from real work.
- Long terminal commands or destructive actions.
- `AUTO_APPROVE=true` as the default showcase path.
- Claims that TeleGravity reads hidden chain-of-thought.
- Claims that every Antigravity build is permanently compatible.

## Suggested caption

> Control your local Antigravity session from Telegram: projects, conversations, visible agent progress, questions, approvals, tools, emergency controls and safe agent supervision — without moving your IDE to the cloud.
