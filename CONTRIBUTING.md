# Contributing to TeleGravity

Thanks for helping improve TeleGravity.

## Development setup

1. Use Node.js 22.12 or newer.
2. Run `npm ci`.
3. Copy `.env.example` to `.env` only for local integration testing.
4. Run `npm run check` and `npm test` before opening a PR.

## Pull requests

Keep changes focused. Include regression tests for bug fixes and explain any Antigravity DOM assumptions you add or change. Prefer semantic/data attributes over broad CSS or text heuristics.

Do not commit tokens, `.env`, screenshots containing credentials, local state under `.telegravity`, or machine-specific paths.

## Integration changes

For changes that touch live Antigravity behavior, describe the Antigravity build/UI state used for verification and whether the change was exercised through `npm run doctor` or a safe local smoke test.

## Scope

TeleGravity is intentionally local-first and Antigravity-focused. Hosted relays, generic IDE support, and unrelated transports should be discussed in an issue before implementation.
