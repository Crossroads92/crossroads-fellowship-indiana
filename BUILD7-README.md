# Church member registration and pastor Connect access

Church members, deacons, elders, ministry leaders, staff and pastors may register. Registration collects name, email, phone, church and a church-role dropdown. Email confirmation and existing general account approval remain required. Signup metadata supplies descriptive information only; it never grants permissions.

Approved general users can submit PDF/Word articles, use the resource library and follow ordinary event reservation links to Zeffy. Connect Groups require a separate server-controlled pastor eligibility flag, or an approved facilitator/administrator account. Selecting or editing a church role does not change this permission.

Administrators approve general account access and pastor eligibility separately in My Account → Load accounts. Contact email comes from the verified account; phone is owner-editable. Contact details are visible only to the account owner and administrators. The administrator list is bounded to the newest 200 accounts. Existing Connect participants and previously requested memberships retain their eligibility. Other pastors can have eligibility confirmed by an administrator.

## Database

`database/BUILD7-SETUP.sql` adds phone and protected pastor eligibility fields, policies, account administration helpers and an audit trigger. It updates both membership RPCs and direct-table policies. The production migration is named `church_member_registration_and_pastor_connect_access`. No published article, category, manuscript or membership history is deleted.

## Verification

The isolated database checks cover contact privacy, self-escalation attempts, direct/RPC membership rejection for approved members, descriptive role changes, independent general approval, administrator pastor eligibility, revocation, preserved participants, contact administration, audit records, and a member article proceeding through approval and public publication with its category and file access intact.

Browser checks used local account fixtures with the production account/groups/events/submissions modules. Verified the registration payload contains only descriptive fields, a deacon can open article submissions and Zeffy event registration, the deacon has no membership button, an eligible pastor has a membership button, administrator controls separate the approvals, and phone profile updates fit a 390-pixel phone screen. No real test account or email was created. Live checks verify the installed schema, restrictions, release files and public resource availability. Actual event reservations are completed on Zeffy and were not placed during testing.
