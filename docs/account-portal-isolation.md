# Account portal isolation

RentPing uses one Supabase Auth project for both portals. Authentication alone
is not authorization. The password and OAuth callbacks now check database
membership before accepting a portal-specific session. A wrong-portal login
clears only the newly created local session and displays the same generic
authentication error as invalid credentials. OAuth callback failures also use
one failure notice; public responses do not disclose the account's role.
An already authenticated user visiting an entry page is redirected to their
actual portal rather than being signed out.

Migration `20261231085043_account_portal_isolation.sql` adds
`profiles.account_portal`. Existing memberships and rental-related history
determine the backfill. A new email registration records the selected portal
when its profile is created. First-time OAuth and legacy unclassified accounts
can establish a choice once; subsequent user metadata edits cannot change it.
The existing RLS and column UPDATE grants remain in place. Membership insertion
or role changes that conflict with a recorded portal are rejected in the
database, including calls through privileged workspace/invitation RPCs.
Existing memberships remain the authority for access to workspace data.

Run `npm run test:portal-isolation` for an isolated production-build browser test
of both existing and unconnected account types, wrong-portal login rejection,
correct-portal login, cross-tab redirects, and direct protected URL access.
The test uses a local fake Supabase API and fictional credentials, not live
customer accounts. Live Google OAuth requires separate configured-provider
testing.
