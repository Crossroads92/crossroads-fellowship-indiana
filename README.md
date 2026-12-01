# Crossroads Fellowship Indiana — Version 4.0 Alpha 2 Build 2

Account Reliability. Built from the supplied Build 1 files. Official horizontal, vertical, icon and pathway images and the original pathway booklet are included unchanged. Existing ministry worksheets, church directory, resources, events and account/group features are preserved. Build 3 is deferred.

## Use the package

1. Extract the ZIP. Its `Crossroads-4.0-Alpha2-build2` folder is the complete static application. There is no app compilation or dependency installation step.
2. For a local preview, open a terminal in that folder and run `python3 -m http.server 8080`, then visit `http://localhost:8080`. Do not double-click index.html; authentication needs an HTTP(S) origin. Service-worker registration in this app is enabled only on HTTPS.
3. For your GitHub preview branch, copy the contents of that folder into the existing static app root, including `vendor/`. Keep the original Build 1 branch for rollback. No branch, remote, hosting or production changes were made as part of this delivery.
4. Use an HTTPS preview origin for installed-app and service-worker checks. Email confirmation returns to the directory containing index.html, including a subdirectory if the app is hosted in one.
5. Your Supabase Auth redirect allowlist must already permit the chosen preview callback URL. This delivery did not change Auth settings. If a new preview URL is not allowed, confirmation may return to the configured Site URL instead; have the project owner configure it before live testing.
6. Test with authorized test accounts before any production release. Do not run SQL or apply a database migration for this package; none is included or required by these client changes.

Project: `cwpwvintxemnquiemnqw`. Only the original browser-safe publishable key is included. Never replace it with a service-role or secret key.

## Build 2 behavior

- Supabase JavaScript client **2.120.0** is pinned and bundled locally at `vendor/supabase-2.120.0.js`; the app does not depend on a runtime CDN. The original npm archive was checked against its published SHA-512. `vendor/supabase.lock.json` records its exact origin, version, archive integrity and local bundle SHA-256. Retain the bundled MIT license.
- The SDK persists sessions in browser local storage, automatically renews tokens and handles email confirmation redirects. Storage uses the project-specific `cf-auth-cwpwvintxemnquiemnqw` key. Build 1 had no persisted session to migrate. Browser storage denial falls back to memory with an explicit warning.
- Fresh permissions are obtained from Auth `getUser()` and the caller's database profile on startup, every app navigation, foreground/focus, pageshow, reconnect and every **30 seconds while visible**. Private UI is removed at the start of verification and when the app goes into the background or offline. Server rules continue to enforce database access.
- Private contact details, joins/leaves and administrator controls require a currently verified profile. Approval or role changes remove restricted controls as soon as detected. Delayed results from an older account/access check cannot restore them. Mutations recheck permissions before sending.
- Public groups are always fetched without the saved user's token. Their directory stays available when the profile check or private contacts/subscriptions fail. Offline groups still need a network connection; the static ministry tools can use the offline app shell after it has been cached.
- Registration asks for full name, church and ministry role. These descriptive fields are saved with the Auth registration request. The existing database trigger creates only an empty profile. On the first authenticated visit after email confirmation, the app fills only blank descriptive profile fields, verifies the returned row and clears the pending signup metadata. It never writes a profile anonymously, creates a client-side replacement profile, or copies approval/authorization role from user-editable metadata. Existing nonblank profile values win.
- Profile updates send only full_name, church_name and ministry_role. Missing profiles fail closed with a retry/contact message. No client-side INSERT or UPSERT grants access.
- Loading/disabled controls, timeouts, current-user checks and request generations protect overlapping actions. Sign-out hides private UI before the network request and removes this app's persisted auth data. Local ministry worksheets are retained.
- The service-worker cache is now `cf-40-alpha2-build2`. It precaches the complete static app shell, removes older `cf-` caches, updates static assets network-first and never intercepts Supabase requests or URLs containing authentication query data.

## Verification

See `TEST-REPORT.md`, `tests/behavior-results.json` and `tests/static-results.json` for actual completed checks. The browser suite uses the **real bundled Supabase SDK** with intercepted API responses; it never creates live users, edits live profiles or changes the database.

Run static/syntax checks with Node.js 22 or later:

```
node tests/static.cjs
```

To repeat the browser tests, use Node.js 22+, Playwright 1.62.1 and Chrome. Install test dependencies outside the application folder, or point `PLAYWRIGHT_MODULE` to an existing Playwright installation:

```
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node tests/behavior.cjs
```

On macOS the default Chrome path is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. Set `CHROME_PATH` for another installation. These tests start a temporary local HTTP server and intercept every request to this Supabase project. Never remove the route interception when rerunning them against production.

## Limits and preview acceptance

No live account signup, email delivery, approval edit, session revocation or deployment was performed. Read-only database inspection confirmed the existing profile columns, descriptive-field-only update grants, signup trigger, approval helpers and admin access procedure. This is not a complete audit of every database table or policy. Real SMTP, redirect allowlisting, project session-expiry settings, actual multi-device behavior and installed-app behavior on iOS/Android still require preview acceptance.

Remote permission changes are detected at the next check, normally within 30 seconds while the app is visible, plus network latency. The database applies its own rules per request. If a check fails, private UI stays hidden until a successful verification. This build does not subscribe to database Realtime changes.

Persistent login is specific to a browser and origin. Different preview URLs have separate sessions and worksheets. Clearing storage, browser privacy settings or server-side session policies can require sign-in again. Browser tokens are not encrypted against scripts running on the same origin; avoid untrusted scripts and sign out on shared devices.

If email confirmation finishes on a different device, sign in there: signup descriptive fields are recovered from Auth metadata, not from a device-only draft. If the trigger-created profile is missing, contact the project owner instead of granting insert privileges.

Preview checklist: real email signup and confirmation on the allowlisted origin; approved, pending and administrator accounts; reload/reopen and token expiry; promotion/demotion/revocation while the app is open or backgrounded; sign-out and another-tab sign-out; group join/leave; offline/reconnect; existing ministry tools and original asset links. Perform any account writes only when explicitly authorized for preview testing.

Facilitator dashboards, facilitator approvals, messaging, push delivery, password-reset UI and the remaining Build 3 work are outside this build.
