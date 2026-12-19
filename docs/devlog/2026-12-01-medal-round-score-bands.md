# 2026-12-01: the medals match on Mid Game Strength and Final Board Strength

Rule R-LOBBY-23 (new). Branch `feat/medal-round-score-bands`, on top of `feat/mid-game-strength`
(kcodea/ascent#2958, the recap numbers). Owner: "And then we will use these two scores to redo matchmaking ranks
bronze through ascendant", then, shown a draft table, "use this draft".

## What it does

A rated table is drawn by the two numbers a game's results show. Each medal caps both, and there is no floor:

| Medal | Mid Game Strength at most | Final Board Strength at most |
|---|---|---|
| Bronze | 40 | 40 |
| Silver | 55 | 55 |
| Gold | 70 | 70 |
| Platinum | 80 | 85 |
| Diamond | 90 | 95 |
| Ascendant | no limit | no limit |

A recorded game with a Final Board Strength is seated by these two numbers alone. The older ratings (the early / late
score band, the overall cap, the peak cap) no longer decide it.

## How it is built

- **A board's round score.** The fights it won or tied out of 100 against the 100 random boards of its round
  (`strengthReference.rounds.v1.json`). The game already works this out for each of your boards as it is captured
  (kcodea/ascent#2958). It now uploads with the board: `boards.round_wins` / `boards.round_ref`.
- **A recorded game's two numbers.** `pool_round_scores()` derives them from the boards and `pool_strength_refresh`
  writes `pool_runs.strength_mid` / `strength_final`. Mid Game: the average of rounds 7, 8 and 9, half up. Final
  Board: the last board, or the round 15 board for a game that went past round 15. `runRoundScoresOf` is the same
  rule in TypeScript; `roundScoreBands.db.test.ts` holds the two equal.
- **The draw.** `pool_runs_sample`, `pool_runs__pick` and `pool_runs_sample_keys` take `p_mid_cap` and `p_final_cap`.
  The hub's port (`workers/versus/src/core/poolPick.ts`) does the same; `sessionCf.db.test.ts` compares the two on
  135 parameter sets. The client sends the caps, and re-checks them at seat selection on the numbers each row carries.
- **The backfill.** `npm run strength -- roundscores` fights every recorded board of rounds 1 to 15 (the newest 500
  eligible games plus the live ones; `--all` for every game) and writes two files in `supabase/backfill/` (`db:apply` only takes files under `supabase/`; both are gitignored):
  `round-score-bands-apply.sql` (the migration with the scores inside its one transaction) and
  `round-scores-backfill.sql` (the scores alone, for a later top-up or re-score).

## Decisions made without a ruling (each can be overruled)

1. **A game with no Mid Game Strength is judged on its Final Board Strength alone.** 19 of the newest 500 games ended
   before round 9; their final boards are weak (median 13).
2. **A game with no round scores keeps the earlier limits.** The alternative was to leave it out of every medal, as
   an unscored run is today (R-LOBBY-20). That would fill every Bronze to Diamond table with generated seats whenever
   the client, the hub and the database are not all on this change, and again each time the round sets are redrawn
   until a re-score is applied. Cost: the older band table stays in the code, and a game uploaded by a version from
   before this change is still matched the old way until it is re-scored.
3. **The caps never widen.** A table the capped games cannot fill takes generated seats, as with the overall cap.
4. **"Two games in the 80s and two at 90+ per table" (R-LOBBY-17) is unchanged and still reads Run Strength.** A
   Bronze table can now hold a game whose Run Strength is high but whose two numbers are low; at most two of those.
5. **Ranked Duos.** Solo runs at a Duos table are judged by the same rule at seat selection. The server draw for them
   (`versus_cf_ranked`) is unchanged and still sends only the overall cap, so a Duos solo sample can hold games that
   are then passed over. Recorded duo teams are never scored and stay inside every band.
6. **The owner's SQL file is generated, not committed.** It holds the scores of the pool as fetched, and goes stale
   with every new game.

## Measured (pool fetched 2026-12-01 21:59 UTC, 625,100 fights, 622 s)

Games each medal can seat, the players who made them, and seats at 2 per player:

| Medal | Live window (250 games) | Newest 500 games |
|---|---|---|
| Bronze | 58 games, 6 players, 11 seats | 100 games, 7 players, 14 seats |
| Silver | 112, 7, 13 | 185, 7, 14 |
| Gold | 158, 7, 14 | 288, 7, 14 |
| Platinum | 195, 7, 14 | 382, 7, 14 |
| Diamond | 228, 7, 14 | 462, 7, 14 |
| Ascendant | 250, 7, 14 | 500, 7, 14 |

Every game in both windows got both numbers, except the ones that ended before round 9 (6 in the live window, 19 in
the 500), which have a Final Board Strength only.

## Not verified

- Nothing is applied to the live database and nothing is shipped.
- The generated apply file was run on a local throwaway Postgres (it applies and a listed board gets its score). It
  was not run against a copy of the live schema.
- No game was played against a table drawn this way.
- How the two numbers move after a balance patch was not measured.

## Rollout (owners)

1. Merge kcodea/ascent#2958 first (this branch contains it), then this change.
2. `npm run strength -- fetch`, then `npm run strength -- roundscores` (about 10 minutes). Check the printed table:
   every medal should show at least 7 seats.
3. `npm run db:apply -- supabase/backfill/round-score-bands-apply.sql --yes`. Safe before the client ships: an
   older client or hub does not send the two caps and its draw is unchanged.
   Then record the migration itself, so the ledger does not list it as pending (it runs nothing):
   `npm run db:apply -- supabase/migrations/2026-12-11-round-score-bands.sql --record-only --yes`.
4. "Ship Ascent" (Mike or Kevin). It must come AFTER step 3: the new client names `round_wins` / `round_ref` in every
   board upload, and an upload naming a column that does not exist fails.

After step 3, never re-apply `2026-11-08-pool-runs-delta.sql`, `2026-11-22-pool-rolling-window.sql`,
`2026-11-23-strength-v2.sql`, `2026-11-24-strength-peak-cap.sql`, `2026-11-25-strength-peak-from-round-4.sql` or
`2026-11-26-pool-board-scores.sql` on their own; if one must be, re-apply this change's file straight after it.

## Follow-ups

- **Re-score on ship.** kcodea/ascent#2954 makes Ship Ascent re-score the board strength scores after a combat
  change. It does not know the round scores. Once it merges, its step should also run `roundscores`.
- **The 500-game window.** The round sets are drawn from the newest 500 games; the server still seats from the newest
  250 until `2026-12-09-pool-live-500.sql` (kcodea/ascent#2953) is applied.
