# Build 5 test and installation report

## Feature checks

15 upload/review browser checks passed, including PDF and DOCX uploads, normalized empty MIME types, private downloads, invalid files, duplicate submit blocking, draft/file/focus preservation, uncertain request recovery, reload recovery, private feedback, stale-review rejection, another account’s access denial, sign-out races, administrator demotion, backgrounding and failed account checks.

12 isolated PostgreSQL checks passed for ownership, approval, confirmations, file metadata/path limits, forged review/publication/completion fields, Storage reservations, actual file metadata before completion, idempotent finalization, immutable storage, review revision/reviewer tracking and current role revocation.

## Existing features

24 account/resource checks and 22 Events checks passed. The locally bundled Supabase client remains pinned at 2.120.0. All 15 public PDFs and original assets remain present. Static checks passed for hashes, complete cache assets, release URLs, script order and application syntax. Mobile author and reviewer screenshots were inspected.

Total: 73 behavioral/database checks passed, plus static verification. Browser checks use actual app code and SDK with invented users, isolated PostgreSQL policies and intercepted Auth/Storage transport.

## Live installation

Migration build5_private_article_submissions was applied to cwpwvintxemnquiemnqw. Read-only verification confirms row security, a private 5 MB PDF/DOCX bucket, controlled insert/update privileges and the private invoker trigger. The real anonymous REST request is denied with HTTP 401. There were zero submissions before and after setup; no personal manuscript or live test submission was created. No new feature findings appeared in the security advisor. Existing unrelated advisor findings were unchanged.

Do not rerun BUILD5-SETUP.sql. VERIFY-BUILD5.sql is read-only.

## Limits

The first real pastor’s live upload remains an acceptance check. Approval does not automatically publish files. Feedback is in-app; email/push notices are not included. Revisions use a new submission. Manuscript format checks are basic and do not scan for malware. Incomplete reservations/files are retained for safe retries; automated cleanup and more than the latest 200 records per list are not implemented.
