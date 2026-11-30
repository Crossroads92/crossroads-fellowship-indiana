# crossroads-fellowship-indiana
Official Crossroads Fellowship Indiana ministry engagement application. Connect. Strengthen. Multiply.

## 4.0 Alpha 1 — Connected Pastors
Deploy to a separate HTTPS preview, not production. Supabase Auth URL configuration must allow the preview and email confirmation destination. Test registration, confirmation, admin login, pending user access, approval, approved contact count, logout, and denial of direct REST requests for anonymous/pending users. Never use a service-role key in the browser. Sessions are intentionally memory-only and require login after refresh or expiration. Password reset, facilitator dashboard, actual messaging, live events/resources, and push delivery are not part of this alpha. Existing ministry worksheets remain browser-local. JavaScript syntax checked; live integration and browser behavior not verified. Existing local profile/admin prototype routes are not security boundaries.

## 4.0 Alpha 2 — first development build
Adds live group directory, approved contact display, join/leave and My Connect Groups, navigation, explicit signup redirect and account busy states. Sessions remain memory-only. Facilitator dashboard, messaging, notification preferences, registration profile fields and persistent sessions are pending. Test on preview only; verify group subscription RLS, approval revocation, email confirmation and regression behavior. No database migrations included. JavaScript syntax checked; live integration not tested.
