# Unranked is a free for all: an Unranked game draws from every pool lane (2026-12-03)

Owner: "for unranked, i think we want it to basically be a free for all. no matter what the game mode/rules/rifts/location
of unranked is, it'll just pull snapshots from both unranked and ranked snapshots."
Rules: R-UNRANKED-06 (new), R-UNRANKED-02 and R-UNRANKED-05 amended. Branch `feat/unranked-free-for-all`.
Builds on `2026-12-02-unranked-own-pool.md` (#2981). Unranked stays OFF (`UNRANKED_OPEN = false`); no patch note.

Before: an Unranked game fetched only its own trial's lane (`unranked:<trialId>`), its table seated its own trial's runs
first, then Ranked runs, and never another trial's run.

## What changed

- **The draw** (`supabase/migrations/2026-12-16-unranked-free-for-all.sql`, NOT applied): `p_pool = '*'` is every lane.
  `pool_runs_sample` and `pool_runs__pick` (so `pool_runs_sample_keys` and `ops.pool_digest`) test the lane as
  `(coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))`. An absent `p_pool` is still the Ranked lane
  only, so every Ranked / Practice / Ranked Duos caller, old or new, is unchanged. Same thirteen-argument signatures.
- **The sampler**: '*' takes the REJECTION branch whenever Ranked would. The id span (`lo` / `hi`) has always been taken
  over every lane of the set, so for '*' every live run in the span matches the lane test: the all-lanes draw is at least
  as dense as the Ranked one and cannot starve. Only a single trial lane still forces the whole shuffle
  (`not in ('main', '*')`). Tested: a limit-4 all-lanes draw is always full, seeded and reaches every lane over seeds.
- **The hub port** (`workers/versus/src/core/poolPick.ts`): `ALL_LANES = '*'`, the same two changes. The parity test in
  `sessionCf.db.test.ts` draws '*' with and without a band at four limits (both branches) and matches SQL run for run.
- **Seat selection** (`sim/lobby/unranked.ts`): `seatQueuePriority` gives every run 0 at a trial table (no priority group),
  and still drops every Unranked run at a Ranked table. `seatableByQueue` is now a plain filter; `preferBy` was removed
  (no caller left). `ALL_POOLS = '*'` is exported.
- **The client fetch** (`ui/opponentPool/trialPool.ts`, `remoteBoards.ts ensureTrialPool`): `unrankedPoolRequest(trial)`
  asks for `ALL_POOLS` in the trial's set. The fetcher's cache is keyed by (pool, set), since every Unranked game now asks
  for the same pool. No band is sent, as before.

## Unchanged, on purpose

- **Recording**: runs still record into their own lane, so a Ranked draw never returns an Unranked run.
- **Windows**: still the newest 500 per (set, lane). The union of the windows is exactly what '*' draws, and a busy trial
  still cannot push a Ranked run out. No change was needed.
- **Strength**: the population stays Ranked-only. Unranked runs keep no percentile strength and are judged under a band by
  their round scores (R-LOBBY-23); the Unranked fetch sends no band, so the draw itself never filters them out.

## Choices (flag to owner)

- **No preference at all** at an Unranked table: its own trial's runs are not tried first. "Free for all" read literally.
  Easy to restore a preference in `seatQueuePriority` if wanted.
- Because the Ranked lane is far bigger than any trial lane, a uniform all-lanes draw is mostly Ranked runs. That is the
  free-for-all as asked; a weighted draw would be a separate call.

## Apply order (owner)

1. Deploy the hub (`workers/versus`) with this PR's `poolPick.ts`. (A hub from before answers '*' with nothing.)
2. `2026-12-16-unranked-free-for-all.sql`, after `2026-12-13-unranked-own-pool.sql`. Before it, a '*' draw from the
   database is empty too; Unranked then seats the Ranked pool on hand. Ranked is untouched either way.
