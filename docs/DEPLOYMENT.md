# Deployment operations

**Current Bastet release.** On November 29, 2026 (Eastern), the controller deployed `a26fd2d3047fc9dabab5f56f50c325d85e4004a3`. The frontend and backend labels matched, both containers had zero restarts, the backend was healthy and the LAN frontend returned HTTP 200. [Party Lobby release](https://github.com/jbright471/Arcane-Ally/pull/16) · [CI checks](https://github.com/jbright471/Arcane-Ally/actions/runs/46296606198)

- Production Chrome recorded zero outgoing `refresh_party` events on signed-out Party Lobby visits at 390 × 844 (touch emulation) and 1280 × 900. On desktop, the DM signed in once and entered the lobby. Chrome recorded one refresh after DM room confirmation, then one additional refresh after a browser disconnect, reconnect and new room confirmation.
- The socket authorization denial count did not increase. A read-only comparison of the production database matched before and after verification when excluding the rotating DM token, security audit entries and their sequence counter.
- The rollback manifest is `/home/bastet/homelab/arcane-ally/backups/20261129T184236Z-a26fd2d/manifest.json`. To restore the previous service references, pass `a26fd2d3047fc9dabab5f56f50c325d85e4004a3` to the controller's rollback command.

### Previous character creation deployment

On November 28, 2026 (Eastern), the controller deployed `02cd07d059e6abb388e147f29c57ca50ea974598`. Character creation now asks you to sign in as DM before showing the form. Both container labels matched the release, the backend was healthy and the LAN frontend returned HTTP 200. [Release PR](https://github.com/jbright471/Arcane-Ally/pull/14) · [CI checks](https://github.com/jbright471/Arcane-Ally/actions/runs/46226190353)

- Production Chrome checks passed at 390 × 844 with touch emulation and 1280 × 900 with a mouse. Signed-out direct and dashboard entry showed the sign-in screen. A successful DM sign-in opened the form at the same URL. Reload and dashboard re-entry worked with the saved session.
- The browser recorded zero character creation attempts. A read-only comparison of the complete production character table matched before and after both sessions.
- The rollback manifest is `/home/bastet/homelab/arcane-ally/backups/20261129T044713Z-02cd07d/manifest.json`. To restore the previous release (`7b57ee17`), use the controller's `rollback 02cd07d059e6abb388e147f29c57ca50ea974598` command.

### Previous Inspector deployment

The verified November 28 production release is `7b57ee17d2585624de40eea5fbe0b3229bbae46b`. It fixes the Combat State Inspector refresh and close behavior. Both Bastet containers reported this revision with zero restarts, and the backend health endpoint returned `ok`. [Inspector release PR](https://github.com/jbright471/Arcane-Ally/pull/12) · [Release checks](https://github.com/jbright471/Arcane-Ally/actions/runs/46202912720)

- The previous release was `e7dfb5282130d55fe1633248633c52051ceda3ef`. [November 13 Codex receipt](DEPLOYMENT_RECEIPT_2026-11-13_CODEX.md)
- The controller saved the rollback manifest at `/home/bastet/homelab/arcane-ally/backups/20261128T234433Z-7b57ee1/manifest.json`. An independent read-only SQLite integrity check of its database backup returned `ok`, and the previous Compose file was present.
- To roll back this release, pass `7b57ee17d2585624de40eea5fbe0b3229bbae46b` to the controller's `rollback` command as described below.

## Ownership and source

Bastet's existing controller owns release operations for the two Arcane Ally services inside the shared `projects-stack`. Do not launch a competing project-local Compose stack.

- GitHub: `https://github.com/jbright471/Arcane-Ally`
- Deployment ref: `refs/heads/automation/arcane-ally-live-baseline`
- Controller: `/home/bastet/homelab/arcane-ally/deployment/arcane-ally-deploy.sh`
- Compose owner: `/home/bastet/homelab/projects/docker-compose.yml`
- Bare repository: `/home/bastet/homelab/arcane-ally/repository.git`
- Releases/backups: `/home/bastet/homelab/arcane-ally/{releases,backups}`
- Persistent database: `/home/bastet/DnD Project/data/dnd.db`
- Frontend: `http://192.168.50.209:5173/`
- Backend health on Bastet: `http://127.0.0.1:3002/api/health`

The default branch, `main`, includes the November 29 release history. Publish Bastet releases through the deployment ref. To carry later releases into `main`, open a pull request targeting `main` and use a merge commit to retain the release history.

## Release sequence

1. Review source/docs and run client tests, explicit type checks/build, configured lint, fresh dependency audits, and server tests with an isolated database and scheduled jobs disabled. Verify affected browser flows. Client lint includes the [documented incremental TS/TSX scope](CLIENT_LINT_SCOPE.md).
2. Commit and push the reviewed release; keep the local tree clean. Confirm GitHub and controller target the same full SHA.
3. Run `status`, then `plan <full-sha>` through the controller. The controller requires the exact deployment-ref head and a fast-forward descendant of the live revision.
4. Run `deploy <full-sha>`. It builds the production image, checks a staging copy of the campaign database, runs the existing REST/access preflight, and verifies a SQLite backup before changing the two service references.
5. Retain the backup manifest, previous image, previous frontend tree, and Compose backup. Verify both revision labels, backend health, frontend response, and affected live routes. Avoid campaign mutations for smoke checks.
6. Record the observed outcome and rollback path. If a controller gate rejects the candidate, resolve the cause within the authorized scope before retrying; never skip preflight/backup checks.

```bash
ssh bastet@192.168.50.209 /home/bastet/homelab/arcane-ally/deployment/arcane-ally-deploy.sh status
ssh bastet@192.168.50.209 /home/bastet/homelab/arcane-ally/deployment/arcane-ally-deploy.sh plan FULL_SHA
ssh bastet@192.168.50.209 /home/bastet/homelab/arcane-ally/deployment/arcane-ally-deploy.sh deploy FULL_SHA
```

## Rollback

Pass the **currently deployed** full SHA, not the desired old SHA:

```bash
ssh bastet@192.168.50.209 /home/bastet/homelab/arcane-ally/deployment/arcane-ally-deploy.sh rollback CURRENT_FULL_SHA
```

The controller finds the matching manifest and restores the previous Compose references/image/frontend. It verifies health and revision labels. It does not automatically restore the database. The November release updates dependencies without a schema migration. Preserve the checked database backup for operator-directed recovery if needed.

## September 17 release preparation

The user authorized documentation, GitHub publication, and deployment. Live status before release: `c16797482fec079795ca5f503f44d992c5ae5d7b`, both services running, backend healthy. GitHub's baseline also includes two newer workflow/documentation commits, which must be preserved.

The user explicitly approved extending the controller's client-only pilot allowlist on September 17. The product change additionally needs `client/package.json`, `client/vite.config.ts`, `server/server.js`, and `server/test/productionServerSecurity.test.js`; `client/README.md` is documentation. The tracked controller copy in `docs/deployment/arcane-ally-deploy.sh` adds only those named paths and preserves all existing revision, staging, backup, and rollback gates. Installation retains the original controller as a dated backup. This preparation record does not claim deployment success.

See [implementation verification](PRODUCT_PLAN_VERIFICATION_2026-09-17.md) for feature scope and evidence. The [dated deployment receipt](DEPLOYMENT_RECEIPT_2026-09-17.md) records the published release and verified live result. Controller validation: `bash -n` and `python3 docs/deployment/test_release_policy.py` passed (16 path-policy cases, including the approved Dockerfile change).

### Build compatibility

The explicit client type check requires testing-library peer types. The Dockerfile client stage uses `npm ci`, matching GitHub; `--legacy-peer-deps` omits those peer packages and failed the first candidate image build before services changed. This is an install-command correction, not a dependency or lockfile upgrade. The user explicitly approved the additional Dockerfile controller scope. The original controller and the intermediate product-scope controller are retained as dated backups.

## October 5 release preparation

The user authorized documentation, Arcane Codex, GitHub publication, and production deployment on October 5. The implementation is recorded in [verification](PRODUCT_PLAN_VERIFICATION_2026-10-05.md). The controller candidate adds only `server/routes/maps.js`, `server/lib/uvttPreview.js`, `server/test/uvttPreview.test.js`, and `server/test/clientStateProjection.test.js` to its existing release scope. The first two are runtime changes; the other two are test-only. All revision, staging, backup, health, and rollback gates are retained.

The policy suite includes 23 cases, including negative checks for adjacent unreviewed server routes/helpers, the projection implementation, authorization, schema, dependencies, environment, and database paths. The installed controller passed syntax and all 23 cases; the prior controller is retained as `arcane-ally-deploy.sh.pre-battlemap-20261005`. PR #4 deployed the product/Codex release; production mobile testing found a hidden-field layout issue, corrected and deployed through PR #5. Both passed CI, staging, backup, and health gates. See the [October receipt](DEPLOYMENT_RECEIPT_2026-10-05.md) for final revision and rollback evidence.

## October 22 release

- You authorized commit, push, and deployment after the product-polish implementation and synthetic app tests. [PR #6](https://github.com/jbright471/Arcane-Ally/pull/6) merged after client/build and server checks passed.
- The unchanged controller accepted and deployed `417ae5e4ef2ebe42ed5ddc827e7405b9bf3532e7`; syntax, 23 path-policy cases, copied-database staging, backup, and live health checks passed. No allowlist expansion was needed.
- Read-only live routes, Rules Sage dismissal/focus/drafts, and Codex filtering passed. Authenticated health/legend acceptance remains the synthetic-data walkthrough, not a production campaign mutation.
- The release receipt records the new backup manifest, exact previous/target images, independent backup verification, and rollback command. Runtime dependency advisories remain a separate security-maintenance task; this release does not establish security readiness.

## November 13 candidate preparation

- Local candidate: `C:/Users/brigh/Documents/Arcana Ally/arcane-ally-update-20261113`, branch `implementation/product-briefs-20261113`, based on published documentation HEAD `1e87eb4513d06bd6742617dc13373c1a06970b06`. It is not the deployed application.
- The controller candidate adds exact runtime paths `server/package.json`, `server/package-lock.json`, `client/package-lock.json`, and `server/routes/characters.js`; each must trigger an image rebuild. It also adds the test-only dependency/Inspector regression files and `client/eslint.config.js` as non-runtime tooling. Adjacent unreviewed paths remain rejected.
- Retain the installed controller as a dated backup before any authorized installation. Validate candidate syntax/path policy, compare the exact controller diff, and preserve all existing revision, staging, backup, health and rollback gates. The installed controller is unchanged by this local work.
- The preceding bullets record preparation before rollout. You then authorized Bastet deployment. PR #8 passed both jobs, the reviewed controller was backed up/installed and passed syntax/31 policy cases, and exact-revision plan/build/staging/backup/health gates succeeded. That product release deployed `aaeb9848e72f3f23266531bd1884d7c7362f5ace`; installed controller hash is `bb121decabec5185ffd603ba29fd95c553ee8a9d62d900742cbb2f763f4c77cf`. See its [deployment receipt](DEPLOYMENT_RECEIPT_2026-11-13.md).

## November 13 Codex documentation follow-up

- PR #10 completed the in-app guidance and current repository references. Both GitHub jobs passed before merge; only Codex article strings and Markdown changed.
- Bundled Codex content requires an app rebuild/deployment. The unchanged controller accepted and deployed exact revision `e7dfb5282130d55fe1633248633c52051ceda3ef` through its existing build, staging, backup and health gates.
- The latest backup/rollback and live read-only Guide evidence are in the [Codex receipt](DEPLOYMENT_RECEIPT_2026-11-13_CODEX.md). Publishing that receipt as Markdown/images requires no second app deployment.
