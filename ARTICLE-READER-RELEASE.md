# Published article reading — December 2, 2026

All original library PDFs and newly published PDF and DOCX cards include an in-app reading option and retain their original downloads. The dialog renders PDF pages locally with previous/next controls and an optional page-text view. DOCX reading preserves headings, paragraphs, tables and embedded images; the original layout remains in the download. Converted Word HTML is sanitized and external images are discarded.

The author submission invitation is removed from Home. The Resources invitation and account submission tools remain available. Closing the reader or navigating away releases document resources. Access rules, publication decisions and the 15 original PDFs are unchanged.

## Reading checks

Local browser checks used real CF-015 PDF and Word bytes with local published-record fixtures; no test publication was added to the live database. Visually verified branded PDF page one, page two navigation/text, Word content with both embedded images, unavailable-file feedback, and closing a delayed read before opening another article. Native PDF embedding was blank in the app browser, so the final reader renders pages directly. Download links retain the original file bytes.

## Home page check

Removed the publication invitation from Home while retaining it in Resources. Static checks cover original publication hashes, release assets and application syntax. Reader dependencies are locally bundled from official npm packages, with tarball integrity and individual bundle hashes recorded in vendor/reader-libraries.lock.json.
