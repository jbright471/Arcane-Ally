# Contributing to Arcane Ally

Thank you for helping improve Arcane Ally. Keep changes focused, testable, and safe for public self-hosting.

## Development Setup

Use Node.js 20 and install dependencies with `npm ci` in each package. See the [setup instructions](README.md#quick-start) for running the app.

## Before Opening a Pull Request

Run the [development checks](docs/DEVELOPMENT.md), including the server tests with an isolated database. Verify any affected browser workflow at desktop and mobile widths. Use `main` for general contributions and `automation/arcane-ally-live-baseline` for reviewed Bastet release work.

## Change Guidelines

- Follow existing React, Express, Socket.io, and rules-engine patterns.
- Keep base-sheet data separate from session-state mutations.
- Check new REST endpoints against the [REST access matrix](docs/REST_ACCESS_MATRIX.md). Classify new socket actions and preserve role-specific projections before broadcasting combat state.
- Add focused tests for behavior changes, especially access boundaries and campaign data writes.
- Update the README, Arcane Codex, changelog, and relevant `docs/` file when behavior changes.
- Do not rewrite historical parser files under `files/` unless the task specifically concerns them.

## Privacy Checklist

Before committing, confirm that the diff does not contain:

- Real `.env` values, PINs, tokens, or API keys
- SQLite databases, journals, or backups
- Character PDFs or private exports
- Personal filesystem paths, LAN addresses, hostnames, or infrastructure names
- Private keys, certificates, or production Compose/Portainer configuration

Also confirm no runtime artifact is tracked:

```bash
git status --short --ignored
git ls-files | grep -E '(\.db|\.sqlite|\.sqlite3|\.pdf|\.pem|\.key|\.p12|\.pfx)$'
git diff --cached --check
```

The tracked-file scan should print nothing. Do not stage ignored runtime data merely to bypass this safeguard.

Use generic placeholders in public examples.

## Commit and Pull Request Notes

- Explain the user-visible behavior and why the change is needed.
- List verification commands and any remaining test gaps.
- Call out migrations, changed defaults, security boundaries, or deployment impact.
- Keep unrelated refactors out of the same change.
