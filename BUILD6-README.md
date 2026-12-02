# Build 6 — Publish approved articles

## Publish an article

1. An approved pastor uploads a PDF or Word `.docx` manuscript through **Account → My article submissions**. The optional publication checkbox gives Crossroads permission to publish the manuscript, author name, church and short description after approval. Review feedback and the ministry-benefit field remain private.
2. For an existing submission, its author can choose **Allow publication after approval** in My article submissions. An administrator cannot grant this permission for somebody else. Permission can be withdrawn before publication.
3. Open **Account → Review article submissions**, review the manuscript, select **Approved for publication**, and **Save review**.
4. Choose **Publish to resource library** and confirm the specific article. The button appears only on saved, approved records with publication permission. Save or discard unsaved review edits first.
5. Open **Resources**, or choose **Refresh library** on a library page already open. The article appears with its author, church, category, description and a PDF/Word download. The original file is published; Word is not automatically converted to PDF.

## Unpublish and republish

The review card for a published article shows **Unpublish from library**. Confirming it archives the library entry and blocks new public downloads in the same database transaction, returning the submission to Approved. The author and administrators retain their private manuscript access. Copies readers already downloaded cannot be recalled. Publishing again reuses the original library record rather than creating a duplicate. Authors who want to withdraw permission for an already-published article should contact an administrator to unpublish it first.

## Privacy and reliability

The manuscript bucket stays private. A narrowly scoped Storage GET policy permits public downloads only for a current, managed published library record. Public requests use only the publishable key, with no saved account bearer token. No private review table is exposed anonymously, no permanent signed manuscript URL is created, and the whole bucket is not made public. The service worker caches app assets and the original public PDFs, excluding API responses and manuscript downloads.

An administrator's status change creates/archives the corresponding resource row atomically. The database validates current administrator approval, the author's explicit permission, the saved approval, the completed immutable manuscript and its metadata. A private invoker trigger rejects direct managed-resource edits, forged document paths, publication without consent, and stale or conflicting changes. Submission revisions and a unique source link make retries safe.

The library retains all 15 original publications and ministry tools when offline or when the new feed cannot load. New published records are fetched on entry and through Refresh library; they are not a Realtime feed. Search, category filters and device bookmarks cover both sets. The new feed is limited to the latest 200 entries. Downloads use the original PDF/DOCX and the existing 5 MB limit. There are no automated email/push announcements, conversion service, or malware scanner.

## Installed database and tests

Migration `build6_approved_article_publication` is installed in project `cwpwvintxemnquiemnqw`. **Do not reapply BUILD6-SETUP.sql** or older setup scripts. VERIFY-BUILD6.sql is read-only. No existing article or submission was automatically published. The setup preserves existing resource records and adds managed publication metadata and permission timestamps.

See BUILD6-TEST-REPORT.md and the JSON results under tests/. The database/browser fixtures use invented users and isolated PostgreSQL with intercepted Auth/Storage traffic. Never run fixture schemas against a live project. The application still uses the locally bundled, pinned Supabase 2.120.0 client.

```
node tests/publications-static.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs node tests/publishing-database.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs node tests/submissions-database.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs PLAYWRIGHT_MODULE=/path/to/playwright node tests/submissions-browser.cjs
PLAYWRIGHT_MODULE=/path/to/playwright node tests/behavior.cjs
PGLITE_MODULE=/path/to/pglite/dist/index.cjs PLAYWRIGHT_MODULE=/path/to/playwright node tests/events-browser.cjs
```

The complete static package includes `library.js` and all earlier app assets. Release script URLs use `?v=4.0-a2-b6`; cache `cf-40-alpha2-build6` replaces earlier Crossroads caches. The Build 6 instructions supersede earlier statements that publication is handled outside the app.
