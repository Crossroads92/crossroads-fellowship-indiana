# Shared Crossroads resource library preview

Preview branch only. Neither the main app nor the Webflow production site is changed. The website-style landing page is `/resource-library.html`. The same catalog powers the app at `/#resources`.

## One source, two interfaces

* `publications.js` remains the original white-paper source (15 PDFs), and `public-resource-catalog.js` defines the existing ministry tools, Heartland podcast, eight categories, search, and public submission feed. Both clients reuse this JavaScript module. Categories introduced by a published record appear in both; existing empty categories remain visible.
* The app's existing editorial process stays authoritative. Approved and expressly permitted articles become visible in both clients on load or refresh; website preview also refreshes when revisited and every two minutes while visible. New approved submissions are not duplicated into Webflow.
* The website uses the existing publishable API key without session credentials, GET only. The existing RLS policies remain authoritative, including the protected 2027 constitution. The shared normalizer also excludes the protected item and invalid document paths. Drafts, private submissions, bookmarks, and authenticated features are not exposed on the public landing page. Download requests use the existing storage policy; a withdrawn publication cannot be newly downloaded. Already downloaded files cannot be recalled.
* The public catalogue retains the app's existing 200 managed-submission limit. Original PDFs and tools remain visible if the network feed is unavailable. The app's private lead-pastor view is unchanged.

## Testing and integration

`node tests/shared-catalog.cjs` and `node tests/publications-static.cjs` exercise the shared catalogue and app static release. `node tests/shared-resource-preview.cjs` exercises app/website parity, category/search, downloads and simulated publish/unpublish with network fixtures; it requires an installed Chromium (`CHROME_PATH` can override the executable). No tests update production.

Next: review the standalone preview, then create the Webflow /resources landing using the same hosted catalogue (page-scoped integration, not a duplicate CMS collection), verify browser rendering and mobile accessibility, and confirm the website links only after approval. The preview is marked noindex and clearly labeled. Do not merge into main or publish Webflow without approval.
