# Medal rank — season 3 runbook (owner Supabase steps)

The owner runs every Supabase operation. This is the numbered order for turning on the medal ladder
(`feat/rank-rules-server`), with a verification probe after each step that changes production. **Nothing in
the PR executes against production**; every statement below is something you paste and run yourself.

Read first: `docs/GAME-RULES.md` → *Ranked ladder* (the rules), `supabase/migrations/2026-09-20-medal-rank.sql`
(what step 2 runs), `supabase/functions/submit-rating/index.ts` (what step 3 deploys).

Files you will use:

| File | Purpose |
| --- | --- |
| `supabase/migrations/2026-09-20-medal-rank.sql` | The schema + `settle_rank` block. Idempotent. The season reset at its bottom is commented out on purpose. |
| `schema.sql` | The cumulative paste file; it ends with the SAME block. Run one or the other, not both. |
| `supabase/functions/submit-rating/index.ts` + `_shared/lobbyRating.ts` | The Edge Function (replaces the numeric C3 writer in place — same name). |

The order matters: **schema first, then function, then clients.** A new client against an old function is
told `rejected · server_outdated` and keeps its result queued; a new function against an old schema fails
every settlement with `settle_failed` (retryable — nothing is lost, nothing is written).

---

## 1. Snapshot before touching anything

1. Supabase → **Database → Backups** → confirm today's backup exists (or take a manual one on a paid plan).
2. SQL Editor → run and keep the output somewhere (this is the season-2 ladder you are archiving):

   ```sql
   select user_id, author, discriminator, rating, games_played, updated_at
     from public.profiles order by rating desc;
   ```

## 2. Run the migration (schema + `settle_rank`)

1. SQL Editor → **New query** → paste the whole of `supabase/migrations/2026-09-20-medal-rank.sql` → **Run**.
   It is idempotent; a second run is harmless. The season reset at the bottom is commented out and does NOT
   run here.
2. Verify the columns and the function exist:

   ```sql
   select column_name from information_schema.columns
     where table_schema = 'public' and table_name = 'profiles' and column_name like 'rank_%';
   -- expect: rank_season, rank_rules_version, rank_division, rank_points, rank_demotion_ready,
   --         rank_highest_division, rank_highest_points, rank_revision
   select proname from pg_proc where proname in ('settle_rank', 'rank_result_json', 'rank_profile_json');
   -- expect all three
   select count(*) from public.rank_results;   -- expect 0
   ```

3. Verify a CLIENT cannot write a rank field (RLS). In the SQL editor these run as `postgres`, so test through
   the anon REST probe instead — see step 6.

## 3. Deploy the Edge Function

From the repo root (needs the Supabase CLI logged into the project):

```
npx.cmd supabase@2 functions deploy submit-rating
```

(`npx.cmd supabase@2 …` is the repo's convention since 2026-09-22 — no global CLI install; on macOS/Linux use
`npx supabase@2 …`. Claude can run this step from the repo root when asked.)

The function reads `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from the project's
function secrets — the same three the previous `submit-rating` used, so nothing new to set. Confirm in
**Edge Functions → submit-rating** that the deployed version's timestamp is now.

## 4. Smoke-test one settlement (a throwaway account)

1. In a browser with the NEW build, sign in to a throwaway account (or an anonymous session) and finish one
   ranked lobby. Practice does not count — it never submits.
2. SQL Editor:

   ```sql
   select run_id, placement, division_before, points_before, division_after, points_after,
          demotion_ready_after, applied_delta, promotion_unlocked, promoted, demoted, created_at
     from public.rank_results order by created_at desc limit 5;
   select author, rating, rank_season, rank_division, rank_points, rank_demotion_ready, rank_revision
     from public.profiles where rank_revision > 0 order by updated_at desc limit 5;
   ```

   Expect one `rank_results` row; the profile's `rank_season = 3`, `rank_revision = 1`, `rating` equal to
   `100 × rank_division + rank_points`, `rank_demotion_ready = false` (a first game from Bronze I can never
   arm the demotion gate — it is a STORED flag, set only by a loss that lands on 0 in a division above Bronze
   III, and `settle_rank` writes it in the same transaction as the points). The check constraint
   `profiles_rank_demotion_ready_where` must read `(not rank_demotion_ready or (rank_points = 0 and
   rank_division > 0))` — since 2026-09-21 the flag is valid at 0 in ANY division above Bronze I, no
   longer only at a medal's lowest division:

   ```sql
   select pg_get_constraintdef(oid) from pg_constraint where conname = 'profiles_rank_demotion_ready_where';
   -- expect: CHECK (((NOT rank_demotion_ready) OR ((rank_points = 0) AND (rank_division > 0))))
   ```

   Postgres deparses the constraint with its own parentheses (one pair around every operator and one more
   around the whole expression), so compare the MEANING, not the exact string: the flag may only be true at
   `rank_points = 0` with `rank_division > 0`. Any `% 3` term still present means the old constraint is in
   place and the migration's `drop constraint … add constraint` pair has not been run (§6c).
3. Optional dedupe check — Edge Functions → **submit-rating → Logs**: re-trigger the same submission from the
   client (DevTools → `useGame.getState().retryRankSubmission()` won't resend a confirmed one, so use the
   Network tab's *Replay XHR* on the `submit-rating` call). The response carries `"deduped": true` and the
   profile's `rank_revision` stays 1. The log line `rank parity mismatch` must NOT appear — if it does, stop
   and report it (the SQL and TS rules copies disagree).

## 5. The season reset — run ONCE, deliberately

This is the owner decision (2026-09-20): everyone starts season 3 at Bronze I 0/100. Old ratings are
archived into `season2_rating`; nothing is deleted. Do this only after step 4 proved a settlement works.

```sql
update public.profiles set season2_rating = coalesce(season2_rating, rating);
update public.profiles set
  rank_season = 3, rank_rules_version = 1,
  rank_division = 0, rank_points = 0, rank_demotion_ready = false,
  rank_highest_division = 0, rank_highest_points = 0,
  rank_revision = rank_revision + 1,
  rating = 0, updated_at = now();
```

`rank_revision + 1` (never `= 0`) is what makes every already-updated client adopt the reset on its next boot:
a client ignores a server profile whose revision is OLDER than its mirror. The same rule applies to any
hand-edit later — **if you ever change a rank by hand, bump `rank_revision` in the same statement.**

Verify:

```sql
select count(*) filter (where rank_season = 3) as reset, count(*) as total,
       max(rank_division), max(rank_points), max(rating)
  from public.profiles;
-- expect reset = total, all maxes 0
select count(*) filter (where season2_rating is not null) from public.profiles;  -- the archive is populated
```

## 6. Verify from the outside — the anon REST probe

Replace `<url>` with the project URL and `<anon>` with the anon key (Project Settings → API). These are the
same two values the game ships with, so nothing here is secret.

1. **Reads work and carry the rank columns** (200 + a JSON array):

   ```
   curl -s "<url>/rest/v1/profiles?select=author,rating,rank_division,rank_points,rank_revision&order=rank_division.desc,rank_points.desc&limit=5" \
     -H "apikey: <anon>" -H "Authorization: Bearer <anon>"
   ```

2. **A client cannot move a rank** (expect an empty `[]` or a 401/403 — never a row with the new value).
   Use a real user JWT for a fuller test (copy `access_token` from DevTools → Application → Local Storage →
   the `sb-…-auth-token` entry) as the Bearer:

   ```
   curl -s -X PATCH "<url>/rest/v1/profiles?user_id=eq.<that user's id>" \
     -H "apikey: <anon>" -H "Authorization: Bearer <user jwt>" -H "Content-Type: application/json" \
     -H "Prefer: return=representation" -d '{"rank_division": 17, "rank_points": 100}'
   ```

   Expected: a `42501` "new row violates row-level security policy" error (or `[]`). Re-read with the probe in
   (1) and confirm the row is unchanged.

3. **The legacy RPC is gone** (expect 404 `PGRST202` — function not found):

   ```
   curl -s -X POST "<url>/rest/v1/rpc/submit_own_rating" -H "apikey: <anon>" -H "Authorization: Bearer <anon>" \
     -H "Content-Type: application/json" -d '{"new_rating": 9999}'
   ```

4. **`settle_rank` is not callable by clients** (expect 401/403/404, never a settlement):

   ```
   curl -s -X POST "<url>/rest/v1/rpc/settle_rank" -H "apikey: <anon>" -H "Authorization: Bearer <anon>" \
     -H "Content-Type: application/json" \
     -d '{"p_user":"00000000-0000-0000-0000-000000000000","p_run_id":"x","p_placement":1,"p_season":3,"p_rules_version":1}'
   ```

## 6b. Rule updates after launch (the 2026-09-21 promotion landing)

A rules change that only alters what the server WRITES (no version bump — the client never resolves locally,
it adopts the server's answer) ships as a re-run of the function block plus a function redeploy. For the
promotion landing (a won gate now lands at **10 / 100**, was 0 / 100):

1. SQL Editor → paste the whole `create or replace function public.settle_rank …` block from
   `supabase/migrations/2026-09-20-medal-rank.sql` (from that line down to and including its closing `$$;`)
   → **Run**. Re-running the entire migration file is equally fine; it is idempotent and the season reset at
   the bottom stays commented out.
2. `supabase functions deploy submit-rating` (the bundled `_shared/lobbyRating.ts` carries the same constant;
   without the redeploy every WON promotion settlement logs `rank parity mismatch` — every other transition
   still agrees field-for-field, and even on a promotion the write is still correct; the function's runtime
   check is what disagrees).
3. Smoke test: play one promotion game on a throwaway account at 100 points and win it. Expect
   `rank_results.points_after = 10`, `applied_delta = 10`, `capped_points = 0`, `promoted = true`, and the
   profile's `rank_points = 10`. A 5th place from there must leave `rank_points = 4` with no demotion.
4. Order: SQL first, then the function. The SQL is the writer: until the block is re-run, promotions keep
   landing at 0 (the old rule) and a redeployed function only logs a parity mismatch about it. Nothing is
   corrupted either way; once both copies agree the log goes quiet and the next promotion lands at 10.

## 6c. Rule updates after launch (the 2026-09-21 demotion widening: no instant demotions)

The owner's ruling: *"Hitting 0 MMR should halt the loss and put you in a demotion game. You need to then
bottom-4 that game to demote."* A loss that would cross 0 in ANY division above Bronze I now clamps at 0 and
arms the demotion game (it used to demote to `100 + result` inside a medal, and only a medal's lowest division
was gated). Same shape as 6b, with ONE extra statement pair, because the check constraint changes too:

1. SQL Editor → run the two constraint statements from `supabase/migrations/2026-09-20-medal-rank.sql`
   (`alter table public.profiles drop constraint if exists profiles_rank_demotion_ready_where;` and the
   `add constraint … check (not rank_demotion_ready or (rank_points = 0 and rank_division > 0));` that
   follows) → **Run**. Without this the widened `settle_rank` raises a check-constraint violation the first
   time it arms the flag inside a medal (the transaction rolls back; the game is retried by the client as
   `settle_failed`, so nothing is lost, but nothing settles either).
2. SQL Editor → paste the whole `create or replace function public.settle_rank …` block (down to and
   including its closing `$$;`) → **Run**. Re-running the entire migration file is equally fine (idempotent;
   the season reset at the bottom stays commented out) and does both steps at once.
3. `supabase functions deploy submit-rating` (the bundled `_shared/lobbyRating.ts` carries the widened rule;
   without the redeploy every settlement that crosses 0 inside a medal logs `rank parity mismatch` — the SQL
   write is still what stands).
4. Verify the constraint (the `pg_get_constraintdef` query in section 4 prints it) and smoke test on a
   throwaway account: from
   Gold II 10 (or any division above Bronze I, off a medal floor) finish 8th. Expect
   `rank_results.division_after = division_before`, `points_after = 0`, `demotion_ready_after = true`,
   `demoted = false`, `demotion_unlocked = true`, `applied_delta = -10`, `capped_points = 30`, and the profile
   `rank_demotion_ready = true`. Then finish 5th: expect `was_demotion_game = true`, `demoted = true`,
   `division_after = division_before - 1`, `points_after = 94`, profile `rank_demotion_ready = false`. (A
   top-4 instead: same division, `points_after` = the award, flag cleared.)
5. Order: constraint → function → Edge Function. No client change is required (the client adopts the
   server's result; the rules version stays 1).

## 6d. The MMR ladder (2026-11-28, rules version 2)

The owner retired promotion and demotion games: one MMR number, 1000 a medal, four divisions of 250, the award set by
the medal the game starts in, no strength bonus (R-RANK-MMR-01). Existing ranks and history convert in place
(R-RANK-MMR-02). Ranked Duos moves to the same ladder.

1. **Snapshot** as in step 1 (profiles, `rank_results`, `run_history`, `duos_team_ranks`, `duos_rank_results`).
2. **SQL, both files, in filename order** (`npm run db:apply`, or paste in the SQL Editor):
   `supabase/migrations/2026-12-02-mmr-ladder-duos.sql`, then `2026-12-02-mmr-ladder.sql` (and the achievements
   file `2026-12-03-mmr-ladder-achievements.sql`). Each runs in one transaction and is safe to re-run (a converted
   row is `rank_rules_version = 2` and is skipped).
3. **Check:**
   ```sql
   select rank_rules_version, count(*), max(rank_division) from public.profiles where rank_season = 3 group by 1;
   -- expect: only version 2; max division <= 23
   select count(*) from public.rank_results where was_promotion_game or was_demotion_game;   -- expect 0
   ```
4. **Then deploy** the `submit-rating` Edge Function and the Versus Worker (Ship Ascent deploys the Worker), then the
   client. Order matters: the new function refuses a version-1 submission (`unsupported_rules`), so an old client
   shows "Rank update failed" until it updates, and a version-1 result still queued on a device is refused rather than
   settled on the old rules.
5. **Smoke test** on a throwaway Bronze account: a 1st must give `applied_delta = 100`, `promoted` only when it
   crosses a 250 line, `strength_bonus = 0`.

## 6e. The MMR table retune (2026-12-05, rules version stays 2)

The owner cut 2nd / 3rd to 0.5 / 0.25 of the 1st award at every medal and set Ascendant 4th to 7th to +3 / -24 / -56 / -90
(R-RANK-MMR-01, amended); Ranked Duos follows (each team place = the mean of the two solo places it spans). Same ladder,
new numbers, so the rules version stays 2: no client is refused, and a result queued on a device settles on the new
table.

1. **SQL** (`npm run db:apply`, or paste in the SQL Editor): `supabase/migrations/2026-12-25-mmr-table-retune.sql`. It
   only replaces `settle_rank` and `settle_duos_rank` (same bodies, new award arrays); no data is touched.
2. **Then deploy** the `submit-rating` Edge Function (its `_shared/lobbyRating.ts` table changed; until it is deployed
   it re-derives with the old table and reports `parity: false` on 2nd / 3rd and Ascendant finishes, though the
   SQL result is still the one stored) and the Versus Worker (Ship Ascent deploys it).
3. **Smoke test** on a throwaway Bronze account: a 2nd must give `applied_delta = 50`.

## 6f. Season 0 - Pre Alpha (the reset that ships with Cascades, owner 2026-12-14)

Everyone starts over at Bronze I, 0 MMR, solo and Ranked Duos (R-RANK-SEASON-01). The season counter moves 3 → 4;
players read the name "Season 0 - Pre Alpha". **Do every step in one sitting, at the moment the new build is released.**
From step 2 on, a build from before the reset is refused (`unsupported_season`) and its ranked results are dropped, and
until step 2 a NEW build is refused the same way, so the gap between the server steps and the new build reaching players
should be minutes, not days.

1. **Look first** (read-only): how many standings will be archived.
   ```sql
   select count(*) filter (where rank_season = 3) as solo, max(rating) as top_mmr from public.profiles;
   select count(*) as duos from public.duos_team_ranks where season = 3;
   ```
2. **SQL**: `supabase/migrations/2027-01-06-season-0.sql`. It adds `rank_season()` (returns 4), re-issues the six
   functions that named season 3 so they read it (`settle_rank`, `settle_duos_rank`, `duos_leaderboard`,
   `duos_teams_of`, `live_dir_meta`, `versus_cf_ranked`; each verbatim otherwise), and creates the archive table and
   `archive_rank_season`. It touches no rank data and is safe to re-run.
3. **Deploy** the `submit-rating` and `versus-resolve` Edge Functions and the Versus Worker (all three carry
   `RANK_SEASON` from `_shared/lobbyRating.ts`).
4. **Close the old season, once:**
   ```sql
   select public.archive_rank_season(3);
   -- answers {"season": 3, "solo": <step 1 solo>, "duos": <step 1 duos>}; a second run answers 0 and 0
   ```
   Every season-3 standing is copied into `rank_season_archive`, then each copied solo row is zeroed (division, points,
   career best, `rating`) with `rank_revision + 1` so clients adopt it. A zeroed row KEEPS `rank_season = 3` until that
   player's first Season 0 game: that stamp is what keeps them off the new Leaderboard. Duos rows are copied and left
   alone (every reader asks for the live season). A player who already finished a Season 0 game is not touched.
5. **Check:**
   ```sql
   select public.rank_season();                                                   -- 4
   select kind, count(*) from public.rank_season_archive where season = 3 group by 1;
   select count(*) from public.profiles where rank_season = 3 and (rating <> 0 or rank_division <> 0 or rank_points <> 0);  -- 0
   ```
6. **Release the build**, then smoke-test on a throwaway account: a 1st gives `applied_delta = 100` from Bronze I 0, the
   Leaderboard header reads "Season 0 - Pre Alpha", and the account appears on the board.

**Undo** (nothing was deleted): put `rank_season()` back to 3 and redeploy the previous functions, then restore the solo
rows from the archive:
```sql
update public.profiles p set rank_division = a.division, rank_points = a.points, rank_highest_division = a.highest_division,
  rank_highest_points = a.highest_points, rating = a.rating, rank_revision = p.rank_revision + 1, updated_at = now()
from public.rank_season_archive a
where a.kind = 'solo' and a.season = 3 and a.subject_id = p.user_id and p.rank_season = 3;
```

## 6g. Season 1 (the reset that ships with its three locations, owner 2026-12-22)

Everyone starts over at Bronze I, 0 MMR, solo and Ranked Duos. The season counter moves 4 -> 5; players read "Season 1".
The recorded games of Season 0's Cascades (`set5`) are deleted in the same sitting. **Do every step in one sitting, at the
moment the new build is released**, for the reason given in 6f. Nothing here runs without the owner's yes to the exact rows.

1. **Look first** (read-only):
   ```sql
   select count(*) filter (where rank_season = 4) as solo, max(rating) as top_mmr from public.profiles;
   select count(*) as duos from public.duos_team_ranks where season = 4;
   select count(*) as cascades_boards from public.boards where snapshot ->> 'setId' = 'set5';
   select count(*) as cascades_games from public.pool_runs where set_id = 'set5';
   ```
2. **SQL**: `supabase/migrations/2027-01-10-borrow-newest.sql`, then `supabase/migrations/2027-01-11-season-1.sql`.
   Neither touches a row.
3. **Deploy** `submit-rating`, `versus-resolve` and the Versus Worker (all carry `RANK_SEASON`).
4. **Close Season 0, once:** `select public.archive_rank_season(4);` The answer must match step 1.
5. **Delete the Cascades games** from `boards`, after saving a copy of the rows to a file. `pool_runs` is an index over
   `boards` that a trigger keeps current, so it empties by itself; deleting only from `pool_runs` would let it come back.
6. **Check:** `select public.rank_season();` answers 5, and no `set5` row is left in `boards` or `pool_runs`.
7. **Release the build**, then smoke-test as in 6f step 6. The Leaderboard header reads "Season 1".

**Undo** the ranks as in 6f, with season 4 in place of 3. The deleted games come back only from the saved copy.

## 7. Ship the client

Merge the client PR(s) only after steps 2–3. An OLD client (the numeric build) hitting the NEW function gets
`409 unsupported_season` and simply shows no rating change — it never writes the medal ladder. A NEW client
hitting the OLD function shows `Rank update pending` / rejected `server_outdated` and keeps its result queued
until the function is deployed, at which point the next boot resubmits it.

## Rollback

Do NOT drop tables or delete ledgers. To stop ranked settlement without losing anything:

```sql
revoke execute on function public.settle_rank(uuid, text, int, int, int, bigint) from service_role;
```

Every submission then fails as `settle_failed` (retryable): clients keep their results queued and resubmit
when you `grant execute … to service_role` again. To restore the numeric ladder for display,
`update public.profiles set rating = season2_rating where season2_rating is not null;` — the medal columns
and `rank_results` stay intact for the return.

## Things that were NOT verified locally (honest list)

- The Deno function was not type-checked or run here (no `deno` / `supabase` CLI on the build machine). It
  reuses the previous function's structure line-for-line; the new logic is one `rpc` call plus the parity
  compare. First deploy = first execution: watch the Logs tab on the step-4 settlement.
- The plpgsql `settle_rank` body was not executed against a Postgres here. Its CONSTANTS are CI-checked
  against the client (`lobbyRatingParity.test.ts` reads the migration text) and its full outcome is checked
  at runtime by the function's parity compare; the transaction semantics (lock, dedupe under lock, rollback
  on `raise`) are standard plpgsql. Step 4 is the real test.
