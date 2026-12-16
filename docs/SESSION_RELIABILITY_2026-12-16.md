# Session reliability | December 16, 2026

Local implementation based on deployment revision `01edd074d4029872f46c55a0a1805200a6b7a7ab`. No publication or deployment.

## What changed

- Start Combat now opens the library for a confirmed DM. Selecting a saved encounter waits for a server result. Replacing an active fight asks for confirmation. A transaction covers tracker replacement, encounter presets, session history, round, turn, pins and auras. Invalid starts leave the previous session intact.
- Import file and Paste JSON share the same preview. Existing exports and portable packs are accepted. Importing creates a separate copy. Map references still require the underlying images. Copy JSON carries only the name and monsters. Keep Export for full transfers.
- Library errors, save failures, duplicate submissions, delete confirmation and uncertain import results have explicit handling. Encounter and report copy wait for success or show selectable text. Private prep identifies references to another marker.
- The DM can retry a private link, reveal it deliberately, list active access, replace or revoke it. The server's existing access rules are unchanged. The character sheet tolerates the database's empty object for an empty spell list.

## Local evidence

- Existing code failed the three added server cases and five initial client checks. A separate character fixture reproduced the spell list crash before normalization.
- Final local runs passed 136 client tests across 22 files, 183 server tests across 30 files, both client type checks, scoped client lint, the client production build and 36 release policy cases. The server suite used a temporary database path and disabled scheduled jobs. New encounter tests use in-memory SQLite.
- A synthetic two-creature session survived missing, malformed and forced-insert failures. A restart retained one encounter trigger. Switching to a different encounter produced zero triggers from the first one. Global presets survived. Re-export retained the sample metadata and nested effects.
- Playwright drove the built client on loopback with a real local server, in-memory data, a synthetic DM and disabled jobs. Checks at 390 × 844 touch and 1280 × 900 desktop covered the signed-out gate and lobby, picker, manual copy, paste preview and cancel, file preview and import, cancelling deletion, replacing combat, cast link retry and rotation, companion and cast access, and revocation on open audience tabs. The selected encounter with ID 7 also started via Enter. Each confirmed file import sent one POST. File input used a synthetic browser File. Copy failure used a disabled clipboard API.
- Component tests covered delayed clipboard results, report fallback, failed saves, uncertain imports and switching private notes. Those cases were not all exercised in a browser. Device emulation does not establish physical device behavior.

## Before release

Review the exact new paths in the local deployment controller and its policy tests. The installed controller has not been changed. Preserve the main branch's package versions and guide footer when reconciling. Follow the [deployment runbook](DEPLOYMENT.md) for a separately authorized rollout. No production database, shared campaign, remote controller or GitHub branch was changed by this work.
