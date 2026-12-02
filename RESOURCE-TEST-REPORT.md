# Build 4 Update 2 verification

- All 24 browser checks passed with the pinned Supabase client and intercepted API traffic; no live database writes.
- Restored invitation title/opening passed a fresh focused browser check after the complete run.
- All 15 PDFs downloaded through the test server and matched PDF signatures. Local PDF parsing verified 53 pages and nonempty article content.
- Search, categories, empty results, bookmarks after reload, Home/Resources highlights, direct links, invitation contact link and mobile overflow passed.
- Static checks verified all 15 file hashes, app syntax, release script URLs/order, and complete cache assets.
- The converted two-page unity article was visually inspected. Fourteen source PDFs remain byte-identical.

The original invitation title/opening were recovered from Build Ministry App, November 30, message 550963b4-c242-4804-a918-f7aae5b70dbb. Practical submission guidance was added for the current app. The contact link schedules a discussion with Jon; it does not upload a manuscript.

No Supabase schema or policy changes. This run does not test email delivery, live Zeffy checkout, or installed iOS behavior. Existing database/event/group reports are retained as historical checks.
