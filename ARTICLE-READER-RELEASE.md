# Published article reading — December 2, 2026

All original library PDFs and newly published PDF and DOCX cards include an in-app reading option and retain their original downloads. The dialog renders PDF pages locally with previous/next controls and an optional page-text view. DOCX reading preserves headings, paragraphs, tables and embedded images; the original layout remains in the download. Converted Word HTML is sanitized and external images are discarded.

The author submission invitation is removed from Home. The Resources invitation and account submission tools remain available. Closing the reader or navigating away releases document resources. Access rules, publication decisions and the 15 original PDFs are unchanged.

## Reading checks

Local browser checks used real CF-015 PDF and Word bytes with local published-record fixtures; no test publication was added to the live database. Visually verified branded PDF page one, page two navigation/text, Word content with both embedded images, unavailable-file feedback, and closing a delayed read before opening another article. Native PDF embedding was blank in the app browser, so the final reader renders pages directly. Download links retain the original file bytes.

## Home page check

Removed the publication invitation from Home while retaining it in Resources. Static checks cover original publication hashes, release assets and application syntax. Reader dependencies are locally bundled from official npm packages, with tarball integrity and individual bundle hashes recorded in vendor/reader-libraries.lock.json.

## Phone readability and new-publication checks

The phone reader defaults to reflowed PDF text at 18 px, with Standard/Large/Extra large text settings (18/20/22 px). Original page preserves charts and images. Word reading uses the same text sizes and responsive images. The dialog keeps the reading pane scrollable in portrait and landscape, with touch-sized controls and a bounded header. Scanned image-only PDF pages use the original page and show an explanation.

Verified at 390×844 and 320×568, plus 844×390 rotation: no horizontal reading-pane overflow; PDF Reading view defaults correctly; text changes to 22 px; original-page mode and page navigation work; Word images load and fit. Local published-record fixtures use the production library code and real CF-015 files. Both PDF and DOCX downloads were exercised from the publication card and from the reading dialog. All four saved files matched the source bytes and SHA-256 hashes exactly. No test article was published to the live database.

## Registered contribution invitation

The Resources invitation and direct contribution page now require a signed-in account with a current verified profile. The invitation is hidden while access is unknown and for guests. Sign-in and sign-out events update the card and direct route immediately. Existing Crossroads approval requirements for manuscript uploads remain in place. Published article reading and downloads remain public.

Checked anonymous, unverified session, stale profile, registered pending approval, approved account, and sign-out states. Browser checks with local account fixtures confirmed card visibility, direct-link protection, immediate removal on sign-out, and continued guest PDF reading/download availability. No published article or category was modified.
