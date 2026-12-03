# 2026-12-01: Ship Ascent re-scores the opponent pool after a release that changes combat

Rule R-STRENGTH-RESCORE-01 (new). Code: `scripts/ship.mjs` (step 9), `apps/desktop/ship/shipLib.mjs`,
`packages/tools/src/strength/` (`rescore`). Owner: "how do we fix these discrepancies? this is bad for us", then
"build the re-score into ship ascent".

## The defect

A recorded board's strength score is its win rate over 160 test fights. It is saved when the game is uploaded and was
never recomputed. After a balance change, a recorded game kept the strength it had under the old rules while its boards
fought under the new ones, and both the recap and the rank bands kept reading the old number.

Measured on the live pool on 2026-12-01 (read-only, `npm run strength`):

- A Gorun recording from 2026-11-28: Run Strength 64 with the Blade Mastery it was recorded under (+3, +3 per 8
  attacks), 37 with the one released in v0.2.22 (+1, +1 per 5). The game showed the old number.
- All 9 live Gorun runs were recorded before that release.
- The scoring itself is sound: over 3,717 real recorded fights the higher-ranked board won 70% within 10 percentile
  points, 82% at 10 to 20, 93% at 20 to 30 and 97% or more beyond. The reference boards are not saturated. So the fix
  is to keep the stored scores current, not to change how a board is scored.

## What was built

1. **`npm run strength -- rescore [--out <file>] [--label <text>]`.** Fetches the pool (now with each board's stored
   score), fights every LIVE board with the checked-out rules, and compares. It writes one SQL file holding only the
   rows whose score moved or that had no current score, then rates the pool again, in one transaction (see the
   2026-12-03 update below). Nothing changed means no file, and a stale file is removed. It never writes
   to the backend.
2. **Ship Ascent, step 9.** After the release is published and the saved state is gone, ship compares the shipped
   commit with the previous release. If a file under `packages/core/src` or `packages/content/src`, or one of five
   listed `packages/sim` files (how a recorded board becomes a combat side, the scorer, its reference boards),
   differs, it runs the re-score in the ship worktree at the shipped commit and writes
   `supabase/backfill/rescore-v<version>.sql`. The output then ends with `ONE STEP LEFT` and the `db:apply` line.
3. **`--no-rescore`** skips it for one ship. `--dry-run` says whether it would run and why.

## Decisions (each can be overruled)

1. **After the release, never before, and it cannot fail the ship.** A release must not wait half an hour for fights
   or be undone by a tool error. The cost: between the release and the owner applying the file, the old scores stand.
2. **An owner applies the file; ship does not write to the database.** This is the repo rule for every SQL file
   (`scripts/supabase/apply.mjs`: "builders write migrations, never apply them"). The cost: a step a person can forget.
   Nothing checks that it was applied.
3. **Only when a combat file changed.** Ships happen several times a day and most touch no combat file. When ship
   cannot tell (no previous release, the tag is missing locally, an older saved state), it re-scores.
4. **Only the live window.** A run outside it is never seated or ranked. If the window is widened, run
   `npm run strength -- backfill` (the whole pool) as the 500-run change does.
5. **Only rows that moved.** After most releases few boards change, so the file is small, and "no file" is a clear
   answer.
6. **The backend settings come from the developer's `.env` files**, passed in the environment: the ship worktree is
   clean and has none. Only the three names the tool reads are passed.

## Checked against production (read-only, 2026-12-01)

The comparison was run on 19 live recordings (the 10 newest and the 9 Gorun runs), fetched with their stored scores and
fought with this branch's rules:

- Five of the ten newest recordings (all from 2026-12-01) had no changed row: an unaffected board matches its stored
  score exactly, so the comparison does not invent differences.
- The other five differed on one to three rows, by about one point of win rate. One combat change has merged since
  v0.2.22 (the granted Echo fix).
- Every Gorun recording differed on 10 to 16 rows, by up to 13 points of win rate. The stored Gorun scores equal a
  re-score with the old Blade Mastery numbers put back, so the database does hold the pre-patch scores.

## Not done / not verified

- **The step has not run in a real ship.** The decision, the row comparison and the SQL are tested; `--dry-run` was
  run and reports correctly ("WOULD RUN (3 combat files changed since v0.2.22 ...)").
- **The whole `rescore` command (all live runs, the file written) has not been run end to end**, only the sample
  above. `backfill`, which shares its scoring loop, was.
- Time: measured 2026-12-01, 599,200 fights for 250 live runs took 17 minutes on a busy machine. A 500-run window
  doubles it.
- A game uploaded after the release by a copy that has not updated is scored with the older rules until the next
  re-score.
- The reference boards are fought under the shipped rules too, so a balance change also moves how hard the reference
  set is. That is inherent to a fixed reference and is the reason every live board is fought again, not only the
  boards that hold a changed card.

## Update 2026-12-03: round scores, and the full refresh

Owner, 2026-12-03: "Yes, update #2954", after the PR was found to predate the medal limits.

- **The round scores are re-scored too.** Since #2963 (R-LOBBY-23) the medal limits read Mid Game and Final Board
  Strength, made from each board's ROUND score (`boards.round_wins` / `round_ref`: fights won or tied out of 100
  against the round's set). Those go stale after a balance change exactly like the strength score, and the original
  PR never touched them. `rescore` now fights every live board of rounds 1 to 15 against its round's set as well,
  compares with the stored round score (`roundRowsThatChanged`) and writes only the moved rows.
- **The file runs the full refresh itself.** It used to end with `select public.pool_refresh_dirty();` after the
  commit. That job works only on games queued in `pool_dirty`, and an UPDATE of `boards` queues nothing, so the games
  would have kept their old ratings (found while re-scoring by hand on 2026-12-02). The file is now one transaction:
  the pool job's advisory lock, the strength UPDATE, the round UPDATE, `pool_strength_refresh(null, null, null)` and
  `pool_strength_hist_refresh()`. This is what the hand re-score of 2026-12-02 ran.
- **New round sets trigger it.** `strengthReference.rounds.v1.json` joined `COMBAT_FILES`.

