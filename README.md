# Build 6 — Publish approved articles in the resource library

Read BUILD6-README.md for author permission, publishing, unpublishing, installed database status and limits. Build 6 preserves article uploads, all 15 original publications, account/group features and Events.

---

# Build 5 — Private article uploads and editorial review

Read BUILD5-README.md for pastor/admin instructions, installed database status, retry behavior and limits. This release preserves Build 4 Events, Zeffy reservations and all 15 published ministry articles.

---

# Build 4 Update 2 — Ministry Resource Library

The Resources tab includes 15 recovered ministry publications with working PDF links, search, categories and bookmarks. A featured invitation to contribute appears on Home and Resources. Read RESOURCE-RELEASE.md for sources, editorial handling and submission limits. Direct links: /#resources and /#contribute.

This release uses cache cf-40-alpha2-build4-update2 and script version 4.0-a2-b4-u2. No database setup is required.

---

# Build 4 Update 1 — Safari date entry

The event editor uses separate text boxes for Start date, Start time, End date and End time. Enter a date as MM/DD/YYYY (for example 01/20/2027) or eight digits (01202027). ISO YYYY-MM-DD also works. Enter times such as 10:00 AM, 12:00 PM or 14:30. End date and time are optional together. Dates and times still use the timezone named above the fields.

Typed partial dates, keyboard focus, caret position and scroll position are retained across access refreshes. Private controls are still removed immediately during access verification and stay hidden after role loss. Unsaved event details remain in browser memory and are cleared on reload/sign-out; save as a Draft to keep the event for later editing.

No database setup is required for Update 1. Build 4 is already installed; do not reapply either setup script. All scripts use release URL ?v=4.0-a2-b4-u1 and cache cf-40-alpha2-build4-update1.

The remaining Build 4 instructions below describe the original release; the date-entry instructions above supersede its combined date/time control.

---

# Crossroads Fellowship Indiana — Version 4.0 Alpha 2 Build 4

Events and Zeffy reservations, built on the tested and published Build 3 Update 1 source. All official branding, the original pathway PDF, church directory, group leadership features, and pinned Supabase 2.120.0 bundle are preserved.

## Using Events

Open Events to browse Crossroads Fellowship on Zeffy. The general reservation destination is:

https://www.zeffy.com/en-US/organizations/crossroads-fellowship-2

No dates, individual listings, or reservation links have been invented or imported. Until you add listings, the page points visitors to the Zeffy event collection. Reservations happen in a new Zeffy tab. The app does not collect reservations, take payment, show registration status, or import attendees. No information from the app account is added to the external link.

## Adding event listings later

Sign in with an approved administrator account. Open Account → Manage events, or Events → Manage events.

1. Enter a title and optional description, date/time, location, and individual Zeffy reservation link.
2. Leave the reservation link blank to use the general Crossroads Zeffy page. Only HTTPS links on zeffy.com or www.zeffy.com are accepted.
3. Save as Draft while preparing details. Drafts and archived listings are visible only to administrators.
4. Select Published and save to make a dated event public. A start date/time is required to publish.
5. Cancel event keeps a public cancellation notice and removes that event's reservation button. Archive event hides it from the public list. Archived events can be edited and republished.

Event times are entered in the administrator's device timezone, saved as UTC instants, and displayed in each visitor's device timezone. The editor names the timezone. Nonexistent spring daylight-saving times are rejected. For the repeated autumn hour, the browser's first occurrence is used; choose an unambiguous time or review the displayed time carefully. End time must not precede start time.

A stale save is rejected if another administrator has edited the event. Reload the list and open the latest event before reconciling your changes. Unsaved drafts survive permission refresh in memory on the current page; they are not saved across reloads or browser restarts and are cleared on sign-out/account changes. A creation ID is reused after uncertain failures to prevent duplicate creation. If a save times out, reload the list and check the result before retrying.

## Database installation

Build 3 has already been installed in project cwpwvintxemnquiemnqw. Do not reapply database/BUILD3-SETUP.sql.

**Current project status: Build 4 setup is installed. Do not rerun BUILD4-SETUP.sql on this project.** The following installation instructions apply to a fresh environment.

Build 4 adds a separate cf4_events table and cf4_private trigger schema. It does not change account/group tables, memberships, roles, existing event tables, or live event records. Before installing, inspect the live schema and confirm cf4_events and cf4_private do not already exist and public.is_admin() is the current approved-administrator predicate. Then apply database/BUILD4-SETUP.sql once in a transaction and run database/VERIFY-BUILD4.sql. Reapplying is deliberately refused; do not drop existing objects to force installation. No sample events are seeded.

The public Events page always retains the general Zeffy link. If setup is missing, it reports that event details are unavailable; the administrator editor explains that setup is required. This fallback does not mean installation has succeeded.

## Deployment and cache

The folder is a complete static app; no application build or package installation is required. Upload its contents including vendor/, events.js, and the existing assets to the preview branch. Confirm the Build 4 header, public Zeffy link, account sign-in and administrator editor. Promote to production only after preview acceptance.

All scripts have release URLs ending ?v=4.0-a2-b4. Cache cf-40-alpha2-build4 replaces prior Crossroads caches and includes those exact script URLs. Auth/API responses and callback URLs are excluded. Offline static tools may load, but event data needs a connection. Public event requests use the publishable key without the saved user's bearer token; draft access and writes require a freshly checked administrator session and database RLS.

## Tests and limits

See TEST-REPORT.md and tests/*-results.json for exact runs. Tests use invented users and isolated PostgreSQL/PGlite 0.6.1 with the real pinned Supabase client. All remote Auth/REST calls are intercepted in browser tests. Never run fixture schema files against a live project.

Run static checks with node tests/static.cjs. Database checks use PGLITE_MODULE pointing to @electric-sql/pglite 0.6.1 dist/index.cjs. Browser checks additionally use PLAYWRIGHT_MODULE pointing to playwright 1.62.1 and the existing Chrome installation. Run tests/events-database.cjs, tests/events-browser.cjs, tests/database.cjs, tests/facilitator-browser.cjs, and tests/behavior.cjs. These checks do not verify actual email delivery, live Zeffy checkout, or an installed iPhone app. Events have no Realtime subscription; use Refresh events to fetch newly published details. Listing loads are bounded to 200 entries with an explicit notice when the bound is reached. There is no attendee list, reservation sync, payment integration, email reminder, or event edit-history viewer in Build 4.

The original Build 3/Update 1 SQL and source fixtures remain included for reproducibility and fresh installations; the Build 4 instructions above take precedence for the current project. Do not run earlier setup scripts against the already configured live project.
