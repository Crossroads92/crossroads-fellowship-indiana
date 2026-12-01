# Build 3 Update 1 — cache consistency verification

The preview update versions every script URL, bumps the app cache and bypasses HTTP caching when checking for service worker updates. No database changes are included.

**Fresh verification:** 10 syntax/asset/cache checks and all 13 facilitator/participant browser + isolated PostgreSQL checks passed. The member check runs at a 390 × 844 viewport, opens My Connect Groups and verifies Group announcements and approved-member content. It also confirms pending members cannot read announcements and leaving removes access. Auth/HTTP are fixtures; this is not an iPhone Safari test.

**Live evidence:** the saved Food announcement was returned for Jon Beight’s approved Lafayette membership in a read-only authenticated database check. The iPhone screenshot shows the Build 3 header but lacks the administrator dashboard button. The user reports a Leave group button with no membership badge, meetings or announcements; this is consistent with an older Groups script. Actual iPhone recovery remains to be confirmed after reload.

The following is the historical predeployment Build 3 report; its statements about deployment status describe that earlier point in time. Build 3 has since been installed and deployed.

---

# Version 4.0 Alpha 2 Build 3 — verification report

Build 3 implements the Connect Group facilitator dashboard on the verified Build 2 source. All original images, pathway PDF and church directory remain byte-for-byte unchanged. Supabase JavaScript 2.120.0 remains pinned locally.

**Status:** client and database setup are implemented and tested locally. No Build 3 SQL has been applied to the live Supabase project; no Build 3 source has been uploaded or deployed. The existing preview remains Build 2.

## Account and ministry-tool regression checks

22 checks passed. Run timestamp: 2026-12-01T14:28:45.848Z

Real vendored Supabase client in headless Chrome with simulated Auth/REST responses. No live writes.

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
- PASS: Membership requests/cancellation, My Groups, admin reads and profile edits retain existing features
- PASS: Storage denial keeps sign-in usable with a clear persistence limitation
- PASS: Persistent session restores after closing and reopening the browser context
- PASS: Another-tab sign-out removes private access in both tabs
- PASS: Sign-out network failure still clears local credentials and does not restore access
- PASS: Profile edits remain drafts across permission checks without leaking to another user
- PASS: Storage quota failure falls back to memory even when reads still succeed
- PASS: Duplicate registration submissions are blocked while loading
- PASS: Local worksheets, directory, resources and official branding remain usable
- PASS: No uncaught browser errors

## Facilitator dashboard browser/database checks

13 checks passed. Run timestamp: 2026-12-01T14:35:20.408Z

Real vendored client plus actual SQL routines and policies in isolated PostgreSQL (PGlite 0.6.1), driven by browser controls. Auth and HTTP transport are fixtures. No live writes.

- PASS: Facilitator dashboard displays only assigned groups and scoped roster
- PASS: Unassigned facilitator receives an honest empty state with no private forms
- PASS: Ordinary members cannot open staff UI through direct navigation
- PASS: Account approval button writes through checked RPC and creates audit history
- PASS: Membership approval and removal update real group access and history
- PASS: Meeting create/edit/cancel and announcement publishing use real database actions
- PASS: Members see confirmed meetings and announcements only after membership approval
- PASS: Administrator assignment controls add and remove eligible facilitators
- PASS: Drafts survive permission refresh and never appear under another user
- PASS: Late snapshot cannot restore dashboard after assignment removal
- PASS: Missing server setup shows a clear status and retains public groups
- PASS: Mobile facilitator dashboard stays within the viewport
- PASS: No uncaught browser errors

## PostgreSQL authorization and setup checks

16 checks passed. Run timestamp: 2026-12-01T14:34:48.848Z

The exact included setup executes against a relevant Build 2 schema fixture with the actual inspected helper functions and RLS policies. Positive and negative checks run with authenticated/anonymous database roles, not only an owner role.

- PASS: Setup executes on PostgreSQL; old subscriptions retain approval
- PASS: Anonymous, pending and ordinary members cannot enter staff dashboard
- PASS: Facilitator sees only assigned group; no assignment gives an empty dashboard
- PASS: Facilitator may approve ordinary pending accounts, never self or staff roles
- PASS: New membership requests are pending; cannot self-approve through direct REST columns
- PASS: Cross-group membership review and self-review are denied; stale decisions fail
- PASS: Assigned facilitator creates meetings; outsiders and invalid requests are denied
- PASS: Meeting edits increment revisions and reject stale or cross-group updates
- PASS: Announcements are scoped to approved memberships and cannot spoof authors
- PASS: Declined members may request again; requests to inactive groups are denied
- PASS: Only administrators assign eligible facilitators; assignment removal takes effect immediately
- PASS: Administrator oversight includes immutable history of approvals, assignments and content
- PASS: Legacy administrator access changes are audited and revoked staff fail closed
- PASS: Deleting meetings/announcements respects revisions and logs removals
- PASS: Direct REST privileges deny account escalation, membership reassignment and cross-group management
- PASS: A repeated setup is refused atomically without erasing pending statuses/history

## Syntax, assets and cache checks

9 checks passed. Run timestamp: 2026-12-01T14:35:05.043Z

- PASS: All app, vendor and test JavaScript passes syntax checks
- PASS: Pinned Supabase UMD bundle matches recorded SHA-256
- PASS: Every HTML asset exists; pinned SDK loads before account code
- PASS: Official images, original PDF and church directory are byte-for-byte unchanged from Build 1
- PASS: Service worker precaches every required app asset including SDK and PDF
- PASS: Build 3 cache removes old Crossroads cache and preserves unrelated caches
- PASS: Service worker never intercepts account/API traffic or verification query URLs
- PASS: App shell uses network-first fetching
- PASS: Static app shell falls back to cache offline

## Read-only live inspection

Project `cwpwvintxemnquiemnqw` was inspected with SELECT-only queries for the relevant columns, constraints, role privileges, RLS policies and existing functions. The existing schema has facilitator assignments, meetings and announcements, but lacked group membership approval status and approval history. The setup adds these without assigning real people, promoting roles or sending announcements. The setup uses a dedicated `cf3_private` schema and does not alter permissions on an unrelated existing private schema.

## Visual review

The desktop and mobile facilitator screenshots were visually inspected. Branding remains intact and the 390-pixel mobile viewport has no horizontal overflow. The dashboard screenshot fixtures contain invented users. No real account screenshots or private profile contents are included.

## Package verification

The release ZIP is CRC-tested and each archived file is compared byte-for-byte with the tested source folder. Every package file except SHA256SUMS.txt has a SHA-256 entry in that file. The ZIP's own checksum is supplied separately. Static HTML references and all service-worker-precache assets exist, including facilitator.js, the pinned SDK and the original PDF.

## Remaining limits

The isolated fixture is not a full clone of the live project, its extensions, triggers, ownership and API settings. Live installation, real account approval, email/redirect behavior, actual multi-device behavior and installed-app acceptance are unverified. Test the setup against a staging copy before a separately authorized live installation. No real facilitator assignments have been created. Assigned facilitators may approve ordinary pending general Crossroads accounts fellowship-wide, but can review membership/manage content only in their assigned groups. Existing subscriptions are preserved as approved; new subscriptions default to pending.

Confirmed/cancelled meetings retain the existing public database policy. Announcements appear in-app for approved group members; email/push delivery and private messaging are not implemented. The README documents bounded alpha-scale result lists, history retention, installation order, and data-preserving recovery considerations. The prior 30-second permission refresh interval and fail-closed behavior remain in effect.
