# Security Policy

TeleGravity controls a local developer tool and can trigger actions in that tool. Treat its Telegram bot token and allowed-user configuration as sensitive credentials.

## Supported versions

Security fixes currently target the latest code on the default development line until the first stable release is tagged.

## Reporting a vulnerability

Please do not publish live credentials, private logs, or exploit details in a public issue. Use GitHub's private vulnerability reporting feature when available, or contact the repository maintainer privately.

## Local security model

- `.env` is ignored and must never be committed.
- `ALLOWED_USER_ID` limits Telegram control to one configured user.
- CDP is intended for local-machine use; do not expose the debugging port to untrusted networks.
- `AUTO_APPROVE=false` is the safer default for new installations.
- Terminal/tool requests are separate interactions and are not silently treated as ordinary approvals.

Run `npm run check`, `npm audit --audit-level=high`, and `npm run doctor` when validating a deployment.
