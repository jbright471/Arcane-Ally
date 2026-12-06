# Security Policy

## Supported Version

Security fixes target the latest Arcane Ally release and the current default branch. Older self-hosted revisions should be upgraded before troubleshooting a security issue.

## Trust Model

Arcane Ally is designed for a trusted home or table network. Use a VPN or an authenticated HTTPS reverse proxy for remote play. Arcane Ally uses a DM session for protected REST routes, revocable player and cast grants, role-specific socket projections, and rate limits on DM sign-in. See the [REST access matrix](docs/REST_ACCESS_MATRIX.md) for route permissions.

## Safe Deployment Checklist

- Replace the sample `DM_PIN` before inviting players.
- Keep `.env`, SQLite databases, character PDFs, private keys, certificates, and deployment files with real addresses out of Git.
- Keep runtime `data/`, `uploads/`, `backups/`, maps, and character exports outside public commits.
- Use HTTPS and a VPN, identity-aware proxy, or reverse-proxy authentication for remote play.
- Do not directly expose the backend port, SQLite storage, or Ollama port to the public internet.
- Restrict file permissions on the database and backups.
- Back up the active `DB_PATH` before upgrades.
- Keep Node.js and npm dependencies updated, and review `npm audit` results before releases.

## DM Session Tokens

DM-authenticated REST requests use `Authorization: Bearer <token>` or `X-DM-Token: <token>`. A successful `POST /api/auth/dm` login replaces the previous token. This means another DM browser may need to sign in again.

Tokens are stored in browser local storage and in the campaign database. Treat browser profiles and database backups as sensitive.

The DM Dashboard validates a saved session before showing protected controls. Expired sessions return the DM to sign-in. Create and revoke player and cast access grants from the DM tools. Keep grant links private and revoke links that are no longer needed.

## Data Leaving the Host

| Feature | Destination |
|---|---|
| AI parsing and generation | The configured `OLLAMA_URL` |
| D&D Beyond import/sync | D&D Beyond services |
| SRD compendium search | Open5e API |
| Voice chat | WebRTC peers and configured network traversal infrastructure |

Review those services and their privacy policies before using them with sensitive campaign material.

## Reporting a Vulnerability

For sensitive reports, use GitHub's private vulnerability reporting or a private Security Advisory when available. Do not publish working exploit details, secrets, or private campaign data in a public issue.

For non-sensitive hardening suggestions, open a GitHub issue with the affected version, observed behavior, and proposed mitigation when possible.
