# Build 6 verification

See BUILD6-TEST-REPORT.md for this release. Earlier reports below are historical.

---

# Build 5 verification

See BUILD5-TEST-REPORT.md and tests/submissions-*-results.json for this release. Older reports below are retained as historical evidence.

---

# Resource release checks

See RESOURCE-TEST-REPORT.md and tests/resources-full-browser-results.json for this release. Earlier reports below describe the previous releases.

---

# Build 4 Update 1 — Safari date entry

Replaces the combined native datetime-local event editor with separate date and time text inputs. Accepts MM/DD/YYYY, eight-digit dates and ISO dates, plus 12-hour or 24-hour times. Calendar dates and clocks are validated before conversion into the same stored UTC timestamps. Existing date values are restored into readable text fields when editing.

Raw partial input, keyboard focus, caret and scroll position survive access refreshes. The editor still disappears during permission checks and after access loss. Account authorization, SQL schema and server policies are unchanged. Every script has a new release URL and the static cache is bumped.

Fresh verification: 22 Events browser + isolated PostgreSQL checks, 13 Connect Group browser regressions and 10 syntax/asset/cache checks passed (45 total). New cases cover partial keyboard input across an access refresh, invalid calendar dates, partial date/time pairs, invalid clocks, noon/midnight/24-hour conversion and dated-event editing without changing the stored instant. The mobile editor screenshot was visually inspected. Tests use invented users and intercepted Auth/REST; they do not create real events.

Native Safari verification and preview deployment are recorded in the delivery response after uploading this package. The original Build 4 installation/release record follows for context; Update 1 needs no database update. Production remains Build 3 Update 1.

---

**Release update:** Build 4 database installation and public preview verification are complete. See RELEASE-STATUS.md for the live checks and remaining limits.

# Build 4 — Events and Zeffy reservations

**Implemented and verified locally:** public Events page, general Zeffy reservation link, future event listings and administrator create/edit/publish/cancel/archive controls. No real event details or reservation links were invented.

**Historical state at initial packaging (subsequently resolved; see RELEASE-STATUS.md):** Build 4 database setup has not been installed. The Supabase connector returned internal errors; the dashboard sign-in then required new OAuth approval. Automatic approval review blocked sharing read-only GitHub email addresses with auth.supabase.io without the user's specific permission. Until database installation, the public Zeffy link works and the editor honestly reports the missing setup. Production remains Build 3 Update 1. Preview deployment is verified separately after upload.

91 checks passed against the final source. Database tests use isolated PostgreSQL/PGlite 0.6.1. Browser tests use the real pinned Supabase 2.120.0 client in headless Chrome with every Auth/REST request intercepted; fixture users are invented. No live database records were created or modified.

## behavior

22 checks passed at 2026-12-01T19:15:54.714Z.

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

## facilitator-browser

13 checks passed at 2026-12-01T19:15:19.606Z.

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

## database

16 checks passed at 2026-12-01T19:15:01.325Z.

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

## static

10 checks passed at 2026-12-01T19:18:20.596Z.

- PASS: All app, vendor and test JavaScript passes syntax checks
- PASS: Pinned Supabase UMD bundle matches recorded SHA-256
- PASS: Every HTML asset exists; pinned SDK loads before account code
- PASS: Every script uses the same unique release URL to avoid mixed cached builds
- PASS: Official images, original PDF and church directory are byte-for-byte unchanged from Build 1
- PASS: Service worker precaches every required app asset including SDK and PDF
- PASS: Build 4 cache removes old Crossroads cache and preserves unrelated caches
- PASS: Service worker never intercepts account/API traffic or verification query URLs
- PASS: App shell uses network-first fetching
- PASS: Static app shell falls back to cache offline

## events-database

12 checks passed at 2026-12-01T19:14:42.896Z.

- PASS: Anonymous visitors read only published and cancelled events
- PASS: Members, facilitators and unapproved administrators cannot manage events
- PASS: Only current approved administrators can read draft and archived listings
- PASS: Blank-date drafts use the supplied general Zeffy link without dummy events
- PASS: Publishing requires valid dates and end time cannot precede start
- PASS: Database independently rejects unsafe or non-Zeffy reservation destinations
- PASS: Revision, timestamps and delete privileges cannot be forged by clients
- PASS: Optimistic concurrency detects stale edits and server increments revisions
- PASS: Cancelling preserves public notice; archiving withdraws the event
- PASS: Stable creation IDs prevent duplicate events after uncertain saves
- PASS: Live role revocation immediately blocks subsequent SQL writes
- PASS: Reapplying setup is refused without losing existing event records

## events-browser

18 checks passed at 2026-12-01T19:17:41.968Z.

- PASS: Empty public Events page opens the general Zeffy link without requiring sign-in
- PASS: Public lists hide drafts, show cancellations, separate past events and escape descriptions
- PASS: Approved participants and facilitators cannot open the event editor
- PASS: Administrator creates a private draft with general Zeffy fallback and no date
- PASS: Administrator edits and publishes event details with device timezone conversion
- PASS: Cancelling retains a public notice and archiving hides the listing
- PASS: Unsafe links, missing publication dates and reversed times are blocked before writing
- PASS: Nonexistent daylight-saving times are rejected instead of silently shifted
- PASS: Draft survives permission refresh; sign-out and another user cannot inherit it
- PASS: Late administrator response cannot restore drafts after role removal
- PASS: Stale event edits preserve draft and cannot overwrite another administrator change
- PASS: Duplicate submits are blocked and retries reuse the same event creation ID
- PASS: Retry after an uncertain creation response reuses its ID instead of duplicating a saved event
- PASS: Missing database setup explains administrator limitation and keeps public Zeffy available
- PASS: Public request failures retain Zeffy fallback and retry recovers listings
- PASS: Public listings finish loading across an account refresh without sending a bearer token
- PASS: Administrator editor and public feed fit a phone viewport
- PASS: No uncaught browser errors

## Visual inspection

The public empty state, published event and administrator editor were captured at 390 × 844. The public empty state and editor images were visually inspected. No horizontal overflow was detected. All official images, original pathway PDF and church directory match the original assets byte-for-byte.

## Verification limits

Live installation still requires inspecting the existing schema and approved administrator helper, then applying BUILD4-SETUP.sql once. The script uses a new cf4_events table and cf4_private trigger schema and refuses to replace existing objects. Do not rerun Build 3 setup against the live project. The full original live schema is not cloned by the isolated fixture. Real Safari/iPhone behavior, Zeffy checkout, actual email delivery and installed-app behavior have not been tested for Build 4.

No attendee data, payments, registration status, email reminders, reservation synchronization or event history viewer is implemented. Event dates are entered in the administrator's device timezone and displayed in each visitor's local timezone. Browser Date chooses the first occurrence of an ambiguous repeated autumn hour; nonexistent spring-forward times are rejected. Public listing loads are bounded to 200 with an explicit limit notice. New listings are fetched by Refresh events; no realtime subscription is added.

## Artifact checks

The ZIP is CRC-tested and every archived file is compared with the tested source bytes. SHA256SUMS.txt covers all other source/package files. A separate checksum covers the ZIP itself. Prior Build 3 setup/tests remain included for reproducibility; follow the current README for deployment.
