# Build 5 — Article Submissions and Review

## Pastors

Open **Resources → Share What You're Learning → Upload and submit an article**, or **Account → My article submissions**. Sign in with an approved Crossroads account. Add a title, author, church, category, short description and ministry benefit. Choose a PDF or Word `.docx` manuscript up to 5 MB, confirm ownership/permission to share for review and acknowledgment of editorial review, and submit.

The manuscript and review status are saved privately in the account. My article submissions shows status, administrator feedback and a private download. Draft fields and a selected file remain in browser memory during access checks; unsaved edits do not survive a reload or browser restart. After an interrupted upload, choose **Finish this upload**, select the same file name and size, and retry. A stable submission ID prevents duplicate reservations and completed storage files cannot be overwritten. To submit requested revisions, create a new submission and identify the earlier article in its description.

## Administrators

Open **Account → Review article submissions**. The queue shows completed submissions with private manuscript downloads. Choose Submitted, Under review, Revisions requested, Approved for publication, or Declined; feedback is required for revision requests or a decline. Save review. The author sees the status and feedback after refreshing their list.

Approval records the editorial decision and keeps the manuscript private. It does not copy it to the public resource library or grant a public link. Actual publication and any further publication permission remain separate editorial steps. Manuscripts are downloaded rather than rendered inside the app. Feedback is shown in the app; no email or push notification is sent.

Conflicting reviews are rejected. The unsaved feedback stays visible alongside the latest saved feedback. **Load latest review (discard draft)** explicitly replaces the local draft before another save.

## Installed database and storage

Build 5 has been installed in Supabase project `cwpwvintxemnquiemnqw`. **Do not reapply BUILD5-SETUP.sql.** `database/VERIFY-BUILD5.sql` is read-only. The setup file is retained for reproducibility and requires the inspected original resources schema, helper functions, policies and empty private manuscript bucket. It deliberately refuses to reapply or to modify an intake that already contains submissions/files.

The existing `resource_submissions` table gains file metadata, upload completion, review revision and reviewer timestamps. Existing `submitted-manuscripts` remains private, now limited to PDF/DOCX and 5 MB. A reservation must exist before upload, and a row becomes a completed submission only after matching Storage metadata exists. Only the submitting approved pastor and approved administrators can read manuscripts. Field grants, row policies and a private invoker trigger enforce ownership, immutable manuscript metadata and administrator-only review. Anonymous access is revoked. No existing published articles, accounts, groups, or events are changed.

The app uses the same locally bundled Supabase `2.120.0` client. Authenticated uploads/downloads use the user's session. It does not create public/signed manuscript links. No private API response, draft, selected file or manuscript blob is placed in service-worker/local storage caches. Downloads use temporary device-local blob URLs and are revoked when access is invalidated.

## Verification

See BUILD5-TEST-REPORT.md and tests/submissions-*-results.json. Test fixtures use invented users and isolated PostgreSQL, with all Auth/Storage HTTP traffic intercepted. Never run fixtures against a live project. The test dependencies remain pinned in tests/test-dependencies.lock.json.

```
node tests/publications-static.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs node tests/submissions-database.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs PLAYWRIGHT_MODULE=/path/to/playwright node tests/submissions-browser.cjs
PLAYWRIGHT_MODULE=/path/to/playwright node tests/behavior.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs PLAYWRIGHT_MODULE=/path/to/playwright node tests/events-browser.cjs
```

The production verification checks the installed schema, private bucket, grants/policies and public signed-out behavior. A real pastor's first live manuscript submission is still an acceptance check; no live personal manuscript or test submission was created. File validation covers extension, MIME, size and a basic client-side signature, not malware scanning or a complete document-format inspection. The review queue and author list show the latest 200 entries. Incomplete reservations/files are kept for safe retries; automated cleanup is not implemented. Existing unrelated Supabase advisor warnings remain outside this change.

## Release and cache

The complete static app needs no build step. Keep all existing assets and `vendor/`, plus the new `submissions.js`. Script URLs use `?v=4.0-a2-b5`; cache `cf-40-alpha2-build5` replaces earlier Crossroads caches. Public PDFs remain available. Private manuscript traffic is excluded. Direct links are `/#submissions` for authors and `/#review` for administrators.
