Build 3 Update 1: see UPDATE-1.md for the cached-script fix and reload instructions. The original Build 3 database migration has already been applied to the connected project; do not run it again.

# Crossroads Fellowship Indiana — Version 4.0 Alpha 2 Build 3

Connect Group facilitator dashboard, built on the verified and deployed Build 2 app. All official images, the original pathway booklet, church directory and existing ministry tools are preserved. The Supabase client remains pinned and bundled locally at version 2.120.0. Build 2 session persistence, token renewal, permission refresh and race protections are retained.

## What is included

- An assigned-group dashboard with member counts and a roster.
- General Crossroads account approval for assigned facilitators, without staff-role promotion.
- Separate group membership requests, approval/decline/removal and member-visible request status.
- Meeting creation, editing, confirmation, cancellation, completion and deletion, with device-timezone handling and stale-edit checks.
- In-app announcements with editing/deletion and approved-member visibility.
- Administrator assignment/removal of eligible facilitators and approval/activity history.
- Empty states for unassigned facilitators; private screens disappear during permission checks and after access loss. Draft meeting/announcement fields remain in memory, scoped to the current user and group.
- An atomic, locally tested database setup script and read-only verification queries.

## Current status and use

**Build 3 is packaged and tested, but its database setup has not been applied and it has not been deployed. The existing Vercel preview remains Build 2.**

Extract the ZIP. The `Crossroads-4.0-Alpha2-build3` folder is the complete static application. There is no app dependency-install or build step. For a local view, run `python3 -m http.server 8080` in that folder and visit `http://localhost:8080`. Do not double-click index.html. Account services require an HTTP(S) origin; this app registers its service worker only over HTTPS.

For a working dashboard, first review `database/README.md` and authorize/install `database/BUILD3-SETUP.sql` in the intended environment, then use `database/VERIFY-SETUP.sql`. Do not run the files under `tests/` against a real project. No live database writes or account changes were performed to create this package.

When deployment is authorized, copy the entire app folder contents—including `vendor/` and `facilitator.js`—to the existing preview branch. Do not merge into production as part of a preview deployment. Confirm the chosen preview URL remains in the Supabase Auth redirect allowlist before testing email confirmation. Setup and deployment are separate from creating this deliverable.

An approved facilitator or administrator can then open **My Account → Open facilitator dashboard**. Administrators can select any group; facilitators see only assigned groups. Staff roles are managed through the existing Administrator dashboard in My Account. Group assignments are managed through the new facilitator dashboard. No personal account assignments are guessed or automatically created.

Ordinary members open **Groups** to request membership, cancel a pending request, see approval status, leave a group, and read posted meetings/announcements after approval. General account approval is still required before requesting group membership. General account approval does not automatically approve a group membership.

## Verification and reproducible tests

See `TEST-REPORT.md` and the result files in `tests/` for completed checks and their limits. Account regression tests run the real SDK with simulated API responses. The new dashboard browser tests run the real SDK and the real SQL setup against an isolated PostgreSQL engine; only Auth and HTTP transport are fixtures. No live Supabase writes occur.

Use Node.js 22 or later. Static/syntax checks:

```
node tests/static.cjs
```

The database tests require `@electric-sql/pglite@0.6.1`; browser tests also require `playwright@1.62.1` and Chrome. Install those exact versions in a separate test directory, leaving the static app unchanged. Point the environment variables to the installed package paths:

```
PGLITE_MODULE=/absolute/path/to/node_modules/@electric-sql/pglite/dist/index.cjs node tests/database.cjs
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node tests/behavior.cjs
PGLITE_MODULE=/absolute/path/to/node_modules/@electric-sql/pglite/dist/index.cjs PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node tests/facilitator-browser.cjs
```

The default Chrome path is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. Override it with `CHROME_PATH` elsewhere. The browser suites open temporary local servers and intercept all Supabase calls. Keep that interception enabled. Test fixtures contain invented users and are not live credentials. `tests/test-dependencies.lock.json` records test package versions and the downloaded database test package integrity.

## Reliability and limitations

Sessions remain browser/origin-specific. Permission checks run on app navigation, foreground/focus, reconnect, pageshow and every 30 seconds while visible. Private views are removed during verification, backgrounding, offline transitions and failure. Server-side checks and RLS enforce actual writes and reads. Assignment changes are detected on the next refresh/check; there is no Realtime subscription. Local worksheets are not encrypted or synced. Sign out on shared devices.

The new static cache is `cf-40-alpha2-build3`. It contains the complete app shell and local SDK and removes older Crossroads caches. Account/API responses are never cached. Public groups need a network connection; cached static ministry tools can remain usable offline.

Real SMTP, redirect allowlisting, live account provisioning, multi-device session behavior, installed iOS/Android behavior, and the full project's database deployment environment have not been tested. The database fixture covers the relevant inspected tables/helpers/policies and does not represent every live extension/trigger/integration. Confirmed/cancelled meeting records retain their existing public database visibility. Announcements do not send email or push notifications. See the database README for authorization decisions, query limits and recovery considerations.
