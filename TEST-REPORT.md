# Build 2 verification report

Version 4.0 Alpha 2 Build 2 — Account Reliability

Generated: 2026-12-01T09:04:04-05:00

## Syntax and static checks

9 checks passed. All app JavaScript, the pinned vendor bundle and test scripts pass Node.js syntax checks. HTML references exist and the SDK precedes account.js.

- PASS: All app, vendor and test JavaScript passes syntax checks
- PASS: Pinned Supabase UMD bundle matches recorded SHA-256
- PASS: Every HTML asset exists; pinned SDK loads before account code
- PASS: Official images, original PDF and church directory are byte-for-byte unchanged from Build 1
- PASS: Service worker precaches every required app asset including SDK and PDF
- PASS: Build 2 cache removes old Crossroads cache and preserves unrelated caches
- PASS: Service worker never intercepts account/API traffic or verification query URLs
- PASS: App shell uses network-first fetching
- PASS: Static app shell falls back to cache offline

## Behavioral browser tests

22 checks passed, including the no-uncaught-browser-errors check. These tests ran the actual vendored Supabase 2.120.0 client in headless Chrome against intercepted Supabase API responses. All auth/database writes were simulated; no live users or data were changed.

Run timestamp: 2026-12-01T14:03:21.300Z

- PASS: Persistent session survives reload and restores approved profile
- PASS: Expired saved token is refreshed by the actual pinned SDK
- PASS: Navigation refreshes permissions and removes demoted admin controls
- PASS: Approval revocation clears private groups synchronously and preserves public groups
- PASS: Public groups survive private API failure and do not send an auth token
- PASS: Profile failure fails closed while public groups remain usable
- PASS: Delayed private response cannot restore contacts after revocation
- PASS: Sign-out wins a delayed profile race and clears persistent session
- PASS: Foreground checks and 30-second periodic checks detect access changes
- PASS: Signup collects name/church/ministry role without an anonymous profile write
- PASS: Post-confirmation signup metadata fills only blank fields and never privileges
- PASS: Verified email callback restores a session and safely completes the profile
- PASS: Join/leave, My Groups, admin reads and profile edits retain existing features
- PASS: Storage denial keeps sign-in usable with a clear persistence limitation
- PASS: Persistent session restores after closing and reopening the browser context
- PASS: Another-tab sign-out removes private access in both tabs
- PASS: Sign-out network failure still clears local credentials and does not restore access
- PASS: Profile edits remain drafts across permission checks without leaking to another user
- PASS: Storage quota failure falls back to memory even when reads still succeed
- PASS: Duplicate registration submissions are blocked while loading
- PASS: Local worksheets, directory, resources and official branding remain usable
- PASS: No uncaught browser errors

## Asset and package verification

The official horizontal, vertical, icon and pathway PNGs, pathway booklet PDF and church directory JavaScript match the supplied Build 1 files byte for byte. The official npm archive was verified against its registry SHA-512; the vendored client matches vendor/supabase.lock.json. Every ZIP entry is checked against the build folder after ZIP creation, the ZIP CRC test must pass, and every packaged file has a SHA-256 entry in SHA256SUMS.txt. The external ZIP SHA-256 is supplied alongside the download.

## Read-only Supabase inspection

Project cwpwvintxemnquiemnqw was inspected with SELECT-only queries. The profile has full_name, church_name, ministry_role, role and approved columns. Existing authenticated UPDATE grants cover only the three descriptive columns; role/approved are not directly updatable by that role. The existing signup trigger creates the profile id only. Approval and admin helper functions query stored profiles. The existing admin_set_access procedure checks approved administrator status and rejects self-access changes. Existing public group read and approved contact read policies were inspected. No database migration, Auth configuration change or deployment was performed.

## Remaining acceptance limits

The automated tests establish client behavior under simulated API results. They do not establish real email delivery, redirect allowlisting, real user provisioning, production session settings, every database policy, remote multi-device revocation or native installed-app behavior. Complete the preview checklist in README.md with authorized accounts before release. Remote permission changes are checked on navigation/foreground/reconnect and every 30 seconds while visible; private UI is hidden during verification or failure. Public groups require a connection; offline caching covers static ministry tools only. Build 3 remains deferred.
