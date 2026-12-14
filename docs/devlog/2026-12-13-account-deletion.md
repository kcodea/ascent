# 2026-12-13 — Delete my account (R-ACCOUNT-DELETE-01)

First of the store requirements for the phone apps (Apple requires in-app account deletion), and right for players
regardless. Owner decision 2026-12-13: keep past boards without the name, 14-day grace, type the name to confirm.

- **Server** (`supabase/migrations/2027-01-02-account-deletion.sql`): table `account_deletions`;
  `request_account_deletion`, `cancel_account_deletion`, `account_deletion_status`; `maint.account_purge_run`, daily at
  04:41 UTC. The purge swaps every copied display name that sits beside the player id for one fresh alias, then deletes
  the `auth.users` row and lets the foreign keys do the rest. `pool_runs` follows through the existing `boards`
  triggers. **Not applied yet: the owner runs `npm run db:apply`.** Until then the client hears "absent" and leaves the
  Settings row out.
- **Client**: `accountDeletion.ts` (calls + pure rules), `partyHome/DeleteAccount.tsx` (the row and window), mounted
  last in the Account tab of `PhSettings.tsx`.
- **Verified**: `accountDeletion.db.test.ts` runs the real SQL in PGlite (8 tests: refusal, 14 days, no date drift,
  cancel, table closed to clients, nothing before the date, the purge itself, the log names no one);
  `deleteAccount.test.tsx` (9 tests). NOT verified against the live database: the scrub map was written from the
  migration files, so read the `skipped` column of the first real purge log row.
- **Known gaps and follow-ups**: `docs/design/2026-12-13-account-deletion.md` (replay files in Storage, the Cloudflare
  friends hub record, names with no id beside them, the reserved name, a sign-in notice).
