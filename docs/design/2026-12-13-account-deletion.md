# Account deletion (R-ACCOUNT-DELETE-01)

Owner decision, 2026-12-13 ("Use recommendations"). Needed for the App Store (in-app account deletion is required
for any app that lets people create an account) and right for players regardless.

## What the player gets

- Settings > Account > **Delete account**. A window says what is erased and makes them type their name (the word
  DELETE when they have none).
- Nothing is erased for **14 days**. The row then reads "Account deletion pending" with the date and **Keep my
  account**. They stay signed in, so a guest can cancel too.
- After 14 days the account is erased for good. Boards already played stay in the opponent pool and in other
  players' match history under an alias, "Deleted player #a1b2c3".

## How it works

| Piece | Where |
|---|---|
| Table `account_deletions`, three player functions, the purge, the daily job | `supabase/migrations/2027-01-02-account-deletion.sql` |
| Client calls and the pure rules | `packages/ui/src/accountDeletion.ts` |
| The Settings row and window | `packages/ui/src/partyHome/DeleteAccount.tsx` |
| Tests | `packages/ui/src/accountDeletion.db.test.ts` (the SQL, run in PGlite), `packages/ui/src/partyHome/deleteAccount.test.tsx` |

The purge, per due account, in one transaction:

1. Replace every stored COPY of the display name that sits beside the player's id with one fresh alias (the scrub
   map in the SQL, plus `duo_runs.members` and `duos_match_history.record`). `pool_runs` follows by itself: the
   `boards` triggers re-queue the pool.
2. Delete the `auth.users` row. Cascading tables lose the player's rows; set-null tables keep theirs with no id.
3. Log when and how many rows, never who.

A scrub-map entry this database does not have is skipped and named in the log, never an error.

## To turn it on (owner)

```
npm run db:apply -- supabase/migrations/2027-01-02-account-deletion.sql          # dry run
npm run db:apply -- supabase/migrations/2027-01-02-account-deletion.sql --yes
```

Until then the client hears "absent" and leaves the row out. Check on it with
`select * from maint.account_purge_report();` and `select * from maint.account_purge_log order by id desc limit 20;`.

## Known gaps (follow-ups, in rough priority)

1. **Replay files: closed** (R-ACCOUNT-DELETE-02, owner 2026-12-14 "Erase them"). See "The outside parts" below.
2. **Cloudflare friends-hub record: closed**, same change.
3. **Names with no id beside them.** `lobby_fights.run_a/run_b` keys and moderation log rows keep the old name.
4. **Copies in other players' data.** Their saved runs and replays hold the boards they fought, name included.
5. **Reserved name.** The name filter does not yet stop a living player from calling themselves "Deleted player".
6. **Visibility.** A pending deletion shows only in Settings. A notice at sign-in would be kinder.
7. **A failing account retries daily** and logs a server warning each time; nothing alerts on it yet.
8. **Live schema check.** The scrub map was written from the migration files. Before relying on it, read the first
   real `maint.account_purge_log` row: its `skipped` list names any table or column the live database lacks.

Privacy-policy wording should describe 1 to 4 honestly until they are closed.

## The outside parts (R-ACCOUNT-DELETE-02, 2026-12-14)

Owner: a deleted player's replays are **erased**, not kept anonymised. Snapshots are unaffected: they stay in the pool
under the alias.

| Piece | Where |
|---|---|
| Replay cleared from kept rows, the queue, the Worker's two calls, the Storage policies | `supabase/migrations/2027-01-03-account-erasure.sql` |
| The hourly run | `workers/versus/src/accountErase.ts`, hooked in `hubWorker.ts` `scheduled` |
| The hub record | `FriendHub.eraseAccount()` in `workers/versus/src/hub.ts` |
| Tests | `packages/ui/src/accountErasure.db.test.ts`, `workers/versus/test/accountErase.test.ts` |

1. The purge clears `replay`, `replay_path`, `replay_head` and `tp_v2_version` on the player's `run_telemetry`
   rows (and `replay` on `practice_games`). Result and final board stay; lists no longer offer Watch.
2. The purge puts the id on `maint.account_erasure_queue`: the only place it survives.
3. Once an hour the friends hub asks what is due, removes the files through the Storage API with the publishable
   key (Storage lets anyone delete a QUEUED folder's files and nothing else), clears `hub:<userId>`, and reports.
   The row leaves the queue only when Storage holds nothing more under the folder.

**To turn it on (owner):** apply `2027-01-02-account-deletion.sql` first, then

```
npm run db:apply -- supabase/migrations/2027-01-03-account-erasure.sql          # dry run
npm run db:apply -- supabase/migrations/2027-01-03-account-erasure.sql --yes
```

The hub Worker picks up the run with the next release. Check with `select * from maint.account_erasure_report();`:
`waiting` should return to 0 within an hour or two of a purge.

**Not proven yet:** the Storage API accepting the delete under these policies. It is tested against a stand-in table,
not live Storage. The first real erasure is the test: if `last_error` in the report names Storage, the policy is
the place to look.

**Left open:** a sign-in token issued before the erasure is valid for up to an hour, so a game still open could
reconnect and leave a fresh hub presence record after the clean-up.

## Reports and diagnostics (R-ACCOUNT-DELETE-03, 2026-12-14)

Found while drafting the privacy policy; owner: "Fix them". `supabase/migrations/2027-01-04-account-erasure-reports.sql`,
applied after the two files above. Tests: `packages/ui/src/accountErasureReports.db.test.ts`.

| Table | At erasure |
|---|---|
| `client_crash_reports` | `user_id` set null; the report stays |
| `bug_reports` | identity inside `report.client` removed (account id, name, user agent, locale, session id) |
| `dm_reports` | rows where the player was the sender deleted |
| `moderation.lobby_chat_reports` | rows where they were reporter or reported deleted |
| `moderation.name_flags`, `name_resets` | theirs deleted |
| `moderation.log` | action and time kept; id and names removed |
| `ops.events` | their client write-failure rows deleted |

Expiry, daily at 04:53 UTC (`maint.diagnostics_prune`): crash, error and phone performance reports after 180 days;
client write-failure rows after 90 days.

Left open: bug reports never expire and keep the typed description and game state; another player's report keeps
its chat context (which can name a deleted player) until it expires at 180 days.

```
npm run db:apply -- supabase/migrations/2027-01-04-account-erasure-reports.sql          # dry run
npm run db:apply -- supabase/migrations/2027-01-04-account-erasure-reports.sql --yes
```
