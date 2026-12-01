# Build 4 Update 1 — Safari date entry

Replaces the combined native datetime-local event editor with separate date and time text inputs. Accepts MM/DD/YYYY, eight-digit dates and ISO dates, plus 12-hour or 24-hour times. Calendar dates and clocks are validated before conversion into the same stored UTC timestamps. Existing date values are restored into readable text fields when editing.

Raw partial input, keyboard focus, caret and scroll position survive access refreshes. The editor still disappears during permission checks and after access loss. Account authorization, SQL schema and server policies are unchanged. Every script has a new release URL and the static cache is bumped.

Fresh verification: 22 Events browser + isolated PostgreSQL checks, 13 Connect Group browser regressions and 10 syntax/asset/cache checks passed (45 total). New cases cover partial keyboard input across an access refresh, invalid calendar dates, partial date/time pairs, invalid clocks, noon/midnight/24-hour conversion and dated-event editing without changing the stored instant. The mobile editor screenshot was visually inspected. Tests use invented users and intercepted Auth/REST; they do not create real events.

Native Safari verification and preview deployment are recorded in the delivery response after uploading this package. The original Build 4 installation/release record follows for context; Update 1 needs no database update. Production remains Build 3 Update 1.

---

# Build 4 — release status

Build 4 is installed and deployed to the v4-alpha1 Vercel preview. Production remains Build 3 Update 1.

Preview: https://crossroads-fellowship-indiana-git-v4-alpha1-ntcd7564h6-9333.vercel.app/

The general Crossroads Zeffy link is visible and points to https://www.zeffy.com/en-US/organizations/crossroads-fellowship-2. No individual events, dates, or reservation links were seeded. Approved administrators can use Account → Manage events to add details later.

The Supabase connector initially returned internal errors and became usable again after dashboard sign-in. With Jon's explicit approval for the GitHub email disclosure, Supabase dashboard sign-in was completed. Before installation, live read-only inspection confirmed that cf4_events/cf4_private did not exist, the existing events table would remain untouched, and is_admin() checks the authenticated profile's admin role and approved flag. The exact tested setup SQL was installed in one transaction through the SQL editor. The editor's complete selected query was copied and compared with the prepared SQL before execution. It returned Success. No rows returned.

After installation, live read-only checks confirmed RLS enabled, all four expected policies, zero event rows, no anonymous write/delete privileges, no client delete/truncate privileges, no client revision updates, no anonymous private-schema usage, and an invoker trigger. The deployed public Events page successfully fetched the empty public list and retained the general Zeffy link with zero private UI elements while signed out.

91 local checks passed. The initial 51-file package matched the public GitHub preview revision byte-for-byte. This final package adds this release-status record and refreshes the test report/checksums; application and SQL bytes remain the same tested bytes. Final upload and deployment verification are recorded by the delivery response.

Limitations: the complete live administrator editing flow has not been exercised in a real signed-in browser session; it passed the isolated browser + PostgreSQL tests. No live event records were created for testing. Zeffy checkout, email delivery, installed-phone behavior and reservation syncing are outside this verification.

A further read-only SQL check, running as Jon Beight’s authenticated approved-administrator identity, confirmed that the administrator predicate is true, the empty event list is readable, editable title columns have INSERT/UPDATE permission, and the revision column cannot be edited. This did not change event records or account roles.

The post-installation Supabase security check completed and reported no cf4-specific findings. It retains the pre-existing public SECURITY DEFINER helper warnings and disabled leaked-password protection. These unrelated settings were not changed. Supabase references: [public definer functions](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated definer functions](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
