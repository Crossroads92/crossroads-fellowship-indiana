# Build 3 Update 1 — consistent app files

Fixes mixed cached releases by giving all six JavaScript files a shared, unique release URL. The service worker explicitly caches these URLs, clears prior Crossroads caches and continues to exclude authentication callbacks and API requests. Service worker updates bypass the browser HTTP cache.

No database changes, permissions changes, or account changes. Do not reapply BUILD3-SETUP.sql; it is included as the original Build 3 setup for new installations only.

After the preview deployment, reload Safari. Confirm the header ends with Update 1. Sign in to the approved participant account and open Groups → My Connect Groups → Lafayette Connect. Approved members should see Membership approved, Group meetings, and Group announcements.

The iPhone screenshot showed a Build 3 header but no leadership button, membership badge or content sections, consistent with the older Groups script. Actual iPhone behavior must still be confirmed by the user after this update.
