# Gmail message delivery

Build 11 sends app message alerts from indianapastors@gmail.com using Gmail SMTP on port 465 with verified TLS. Administrators connect a Google app password through My Account → Message notifications → Connect Gmail email delivery. Google 2-Step Verification is required. Passwords are verified with Gmail before being saved encrypted in Supabase Vault. They are never stored in app source or browser storage. Replies go to the administrator who sent the message.

Apply database/BUILD11-GMAIL.sql after the Build 10 notification migrations, and deploy administrator-push with its pinned dependencies and existing independent authentication. The database transport configuration remains service-role-only. The browser receives only readiness, sender and provider information.

Check Gmail connection verifies secure SMTP reachability without sending mail. Send a test email to my address targets only the signed-in user's verified address, with a one-minute throttle. Registered members must choose Email or Both first. Tests cannot specify another destination. Existing consent, audience checks, unsubscribe and retry limits remain in place. SMTP messages have a stable Message-ID; unlike Resend idempotency, this does not guarantee deduplication after an ambiguous network failure. A timeout during DATA is stopped for review.

Validation: worker transport and authorization tests, isolated database consent/audience/security tests, static library integrity checks and Deno type checking passed. Live Gmail authorization and an accepted email test are still required before reporting delivery as working.

Gmail form update: routine settings/account refreshes preserve an unsent password draft in memory for at most two minutes. No browser storage is used. Successful connection, explicit sign-out, account changes, loss of administrator access and expiry clear the draft. Format errors and Gmail failures appear beside the Connect button; a saved provider/sender check is required before confirming connection. Validation: tests/gmail-form.cjs with pinned linkedom 0.18.15 covers these behaviors using fake credentials and no network.

Transport correction: successful void RPC responses (HTTP 204 or an empty body) are handled without JSON parsing. This prevents a false setup failure after Gmail credentials were saved, and lets delivery acknowledgements complete normally. The worker regression test returns realistic empty responses for config and delivery acknowledgements.
