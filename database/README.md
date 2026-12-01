# Build 3 database setup — prepared, not applied

The application includes a complete facilitator dashboard and matching server-side authorization. The Build 2 schema has no membership-review state or approval history, so Build 3 requires `BUILD3-SETUP.sql` before the dashboard can operate. Neither this setup nor any account/group changes have been applied to the live project.

## Review and install

1. Keep the verified Build 2 ZIP/commit for reference and take a recoverable database backup. Test this setup against a separate copy of the current project before authorizing any live installation.
2. Review `BUILD3-SETUP.sql`. It targets the inspected `cwpwvintxemnquiemnqw` schema and runs as one transaction. It refuses a repeated installation; it does not silently reset pending membership decisions or overwrite prior history.
3. Confirm the `cf3_private` schema is not exposed in the Supabase Data API. New privileged implementations and audit records live there; the public RPC wrappers run as the calling user. New privileged functions explicitly check the server identity and role/assignment and have no anonymous execution grants.
4. When installation is explicitly authorized, a database owner can run the entire setup script in the intended project's SQL editor. Do not run the test baseline files against Supabase. Do not grant a browser service-role access.
5. Run `VERIFY-SETUP.sql` afterward. The three public functions should exist; anonymous dashboard/actions and client audit deletion must return false. Membership status must default to pending. All existing subscribers should have retained approved status.
6. Deploy the matching Build 3 app to a preview branch. Keep production on its existing version until real preview acceptance succeeds. This package has not been uploaded or deployed.
7. An approved administrator opens My Account → Administrator dashboard to give the intended person the facilitator role. Then open Connect Group leadership → Open facilitator dashboard, select a group, and assign the eligible approved account. No assignments are created automatically. Do not infer assignments from display names or contact-directory records.
8. Verify with separate administrator, assigned facilitator, unassigned facilitator, pending member and approved member accounts. Test approvals, group isolation, revision conflicts, role/assignment revocation and member content visibility before production rollout.

## Permission decisions

- Approved administrators oversee all groups and assign/remove facilitators. Existing account role administration remains in My Account. A facilitator assignment never promotes an account's role or approves an account implicitly.
- An approved facilitator sees and manages only assigned groups. An unassigned facilitator has no group-management or general-account-approval authority.
- Assigned facilitators may approve ordinary pending **general Crossroads accounts**, as agreed for Build 3. This queue is fellowship-wide and includes only name, church and descriptive ministry role; it excludes email/contact credentials and staff-role approvals. Facilitators cannot approve themselves or create/promote/revoke staff roles. Administrators retain revocation/role controls through the existing checked procedure.
- General account approval and individual group approval are separate. New requests default to pending. Existing subscriptions retain approved status during the update. Users cannot set their own membership decision through direct REST writes.
- Facilitators review group requests only within their assignments. An approval requires an approved general account. Facilitators cannot review their own membership. Declining/removing changes the status to declined and removes group-only content access; the person may request again.
- The existing `is_group_subscriber` helper is tightened to require approved membership. Existing announcement read policies therefore deny pending/declined group members. Confirmed/cancelled meeting records retain the pre-existing public meeting policy. The app explains that confirmed meetings may be public.
- New server actions lock the actor's profile and facilitator assignment during each write and verify scope again. Meeting/announcement edits and deletes require the last seen revision; membership decisions require the last seen status. A concurrent change is rejected instead of silently overwritten.
- Audit triggers record account role/approval changes (including the existing administrator procedure), assignments, memberships, meetings and announcements. Browser users, including administrators, have no direct audit-table mutation privileges. Database owners can still administer their database; this is not an externally tamper-proof compliance ledger.
- History begins at installation. Existing memberships and past decisions are not given invented actors or timestamps. Audit records retain actor display names and metadata; announcement bodies and meeting descriptions are not duplicated into history. Consider your retention policy before production use.

## Compatibility and limits

Installing the SQL changes the behavior of **new** joins from older clients too: a Build 2 join inserts a pending membership, although Build 2 does not show its approval status. Roll out the matching Build 3 frontend promptly after an authorized database installation. The private dashboard reports unavailable if the functions are missing; the public app and worksheets continue to work.

The supplied SQL is a reviewed setup script, not an applied Supabase migration-history entry. Integrate it into your repository's migration process when adopting this package. Do not reapply it merely to populate migration history.

Dashboard reads are bounded: 200 pending account requests, 1,000 member records and admin account choices, 300 meetings and announcements, and the latest 200 accessible audit entries. Member content is limited to the latest 100 meetings and announcements across approved subscriptions. These are alpha-scale views, not an exhaustive paginated export. Add pagination before scaling beyond these bounds.

No automatic email, push, invitations, facilitator identity matching, recurring meeting scheduler, or messaging delivery is implemented. Announcements are in-app posts. General account requests do not include email addresses in this dashboard.

## Recovery

If installation raises an error, the transaction rolls back; inspect the error and schema before retrying. If the frontend needs to be rolled back, the Build 2 files are preserved separately. Rolling back only the frontend does **not** undo new membership rules or erase audit history. Avoid dropping columns/functions or deleting approval/history data as a routine rollback. Prepare and review a separate data-preserving recovery change if the installed schema must be reversed.

The isolated database tests run this exact setup against a relevant Build 2 schema fixture, with the actual inspected helper functions and RLS policies, then exercise `anon` and `authenticated` roles. They do not replace a full staging-copy check of triggers, extensions, ownership, API configuration and other application tables.
