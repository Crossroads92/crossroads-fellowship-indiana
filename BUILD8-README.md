# Sweet & Savvy Connections

Sweet & Savvy is available under Groups for approved pastors' wives. Registration and profile editing include Pastor's Wife as a church-role category. An administrator confirms this separately from general account approval and pastor Connect Group eligibility in My Account → Load accounts.

The private program contains six regional groups and the 18 supplied 2027 gathering dates. Times and locations are marked as to be announced. Meeting dates are stored as dates, avoiding timezone-related date shifts. Eligible wives request membership; administrators review requests and may send a decision note. Members can see their status and feedback, cancel a pending request, or leave a group. Rejoining requires fresh approval.

Administrators may view the program to manage membership requests, but cannot join as a wife without separately verified wife eligibility. Ordinary members, pastors without wife eligibility, unapproved accounts, and guests cannot read the group schedules or request membership. Changing a descriptive church role cannot grant protected eligibility. Sweet & Savvy eligibility does not grant pastor Connect Group access.

## Data and deployment

The production schema migration is `sweet_savvy_private_groups_and_wife_eligibility`, represented by `database/BUILD8-SETUP.sql`. Actual regional names and gathering dates were loaded privately into the access-controlled database; they are not bundled in this public source repository. The schema and test suite use synthetic regional data by default. An owner can supply private fixture inputs through SWEET_SAVVY_DATA_FILE and SWEET_SAVVY_EXPECTED_FILE for exact schedule verification.

API responses remain uncached. The service worker caches only the static app shell. Private eligibility and membership changes are audited. Membership actions use reviewed requests and revision checks to reject stale administrative decisions. Revocation hides private content and blocks subsequent access and approval.

## Verification

Twelve isolated database checks passed, covering exact private schedule inputs, guest/member/pastor denial, unapproved wife denial, self-escalation attempts, separate pastor eligibility, request privacy, administrator approval and feedback, stale reviews, cancellation/rejoining, revocation and audit records. The live stored schedule was independently compared with the supplied dates: six groups and eighteen exact date matches.

Local browser checks used the production modules with fixture accounts: Groups navigation, wife access, all dates, request pending status, administrator approval, member feedback, noneligible account switching, protected administration controls, and a 390-pixel phone layout without horizontal overflow. No real wife account or membership request was created for testing. Static checks verify application syntax, unchanged public PDF hashes, cached assets, and exclusion of private dates from public source files.
