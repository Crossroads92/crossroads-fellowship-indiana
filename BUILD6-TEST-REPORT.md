# Build 6 verification

## Publication and access checks

21 upload/review/publication browser checks passed, including the original upload/review regressions and new author permission, approved-only publishing, public PDF/Word downloads, lost publication responses, consent withdrawal races, unpublishing and stale-library download denial, and blocking publication of unsaved review edits. Public library requests do not send a saved user's bearer token.

10 publication database checks passed for permission provenance, administrator authorization, direct managed-resource edit rejection, atomic publication/unpublication, GET-only public file access, private editorial records, retry idempotency, permission withdrawal/regrant, isolation of unpublished manuscripts, rollback on failure and current role revocation.

12 existing manuscript database checks, 24 account/resource checks and 22 Events checks passed. Total: 89 behavioral/database checks. Static verification covered all 15 original PDF hashes, complete cache assets, release URLs, script order and application syntax. Mobile review and library screenshots were inspected.

## Live installation

Migration build6_approved_article_publication is installed in cwpwvintxemnquiemnqw. The bucket remains private. Both guard functions are private security invokers and are not directly executable by anonymous or authenticated API users. The real public publication query succeeds with HTTP 200 and returns no unpublished records. Anonymous access to private review records remains revoked. No new feature security-advisor findings were reported. No real manuscript or existing submission was published as a test.

## Limits

Browser and data-flow tests use actual app code and pinned SDK, isolated PostgreSQL policies and intercepted Auth/Storage transport. The first live author/administrator publication is still an acceptance check. Word files are published as Word downloads. Library refresh is required for a page already open. Unpublishing cannot recall copies already downloaded. No email/push announcement, automatic document conversion or malware scanning is included.
