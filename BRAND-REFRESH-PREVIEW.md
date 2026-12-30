# Crossroads website-matched app design preview

Preview-only branch based on the released Build 30 constitution update. No Webflow changes, Supabase changes, native App Store release, or production merge. The shared-resource-library preview is independent and remains unmerged.

## Changes

- Exact website colors sampled from its live CSS: navy #2D3C46, charcoal navy #18232A, gold #FCA915, brand green #25B084, dark green #0E4333, light green #9AEAD0, beige #FEE8C3, cream #FFF6E7. The app uses stronger-contrast website colors for readable labels rather than copying low-contrast text/background combinations.
- Anton display headings and Inter reading/control text are locally bundled Google Fonts WOFF2 subsets; included SHA-256 manifest and SIL Open Font License notices. They cache with the installed app, no external font service required at runtime.
- Compact gold header uses the original transparent horizontal logo and preserves Share this app; version and preview label are compact. Home has a beige hero, gold call to action, the unchanged official Pathway image, and dark navy Connect/Strengthen/Multiply cards with decorative SVG icons. Quick access remains light and readable.
- Bottom mobile navigation has the same five destinations and icons, with a gold active state, readable labels and safe-area padding. Resource categories echo the website's navy cards and green icons; resource content, forms, groups, events and accounts use a light surface.
- Existing signed-out Account navigation had an unguarded null form access when no account was open. Added a single null guard so signed-out users can reach the existing login form. No account authorization, RLS, database, editorial, storage or API changes.
- App shell cache, theme color and manifest background updated; existing original PDFs, auth/REST cache exclusions, share and all other routes remain. The separate shared library preview must be reconciled after review; do not merge both blindly.

## Verified

- Static checks: exact tokens, contrast ratios for main text pairs, fonts/manifest/cache, all fifteen original PDF signatures/hashes, app syntax, share functionality, and health question bank.
- Local Chromium at 320/390px phone, 820px iPad, 1280px desktop: no horizontal overflow; fonts rendered; header, CTA, nav, categories, signed-out Account, worksheet calculation, resource search, Groups and Events checked. Supabase traffic intercepted by fixtures; no production writes or account sign-ins.
- Review the provided screenshots and authorized Vercel preview before production. Device-specific real iPhone/iPad, authenticated account/notification checks, and offline install check still required before production.
