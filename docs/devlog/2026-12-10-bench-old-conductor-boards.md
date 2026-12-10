# Benched runs: strong Conductor boards from before v0.2.25 leave the pool (R-POOL-BENCH-01)

**What happened.** Players complained about facing recorded boards built with the old Conductor. Owner 2026-12-10:
"Is it possible to remove any boards that contain Conductor where the board strength is over 90?"

**Why the usual tools do not cover it.** Conductor's Shout is a recruit-phase buff, so it is baked into the stats of a
recorded board. The ship's re-score (R-STRENGTH-RESCORE-01) only fights a stored board again; it cannot rebuild it with
today's Conductor. The rolling window (R-POOL-ROLLING-01) reaches back weeks, well past v0.2.25 (2026-12-05).

**Owner decisions (asked, 2026-12-10).**

- "Board strength" is the ROUND SCORE (`boards.round_wins`, the Mid Game / Final Board Strength number), strictly over 90.
- Only boards recorded before the 2026-12-05 change (v0.2.25, published 2026-12-05 15:58:23 UTC). A Conductor board
  built since then earned its score.
- Bench the WHOLE game, delete nothing. The pool is whole runs (R-LOBBY-08): one board cannot be pulled out alone.

**What was built** (`supabase/migrations/2026-12-31-pool-bench-conductor.sql`, all SQL, no client or hub change):

- `pool_runs.benched` (text, the reason; null = not benched). A benched run is never `eligible`, so everything that
  reads `eligible and live` drops it, and the window fills its place with the next newest run.
- `pool_runs_upsert_from` keeps `eligible` false for a benched run when boards are re-uploaded, re-scored or rebuilt.
  **A later file that replaces this function must keep `and r.benched is null`.**
- `pool_bench_matches(card, before, over)` lists the matching runs (read-only); `pool_bench_card(card, before, over,
  reason)` benches them and refreshes the window, the strength ranking and the histograms. Reusable for the next
  balance change.
- The file ends by benching `n2_conductor`, before the v0.2.25 release, over 90.

**Not done / not known.** The file is NOT applied: an owner runs
`npm run db:apply -- supabase/migrations/2026-12-31-pool-bench-conductor.sql --yes`. How many games it takes was not
measured (no production access from the session). Not caught: boards with no current round score, boards whose
Conductor was sold after buffing, boards recorded after the release by a copy that had not updated.

**Undo.** The ROLLBACK block in the file header (clear `benched`, rebuild, refresh).
