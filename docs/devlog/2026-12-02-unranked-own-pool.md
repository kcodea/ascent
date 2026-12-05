# Ranked seats only Ranked runs; every trial has its own pool (2026-12-02)

Owner: "ranked should never seat unranked/trial boards ONLY ranked. yeah trials/unranked should prob get their own pool".
Rules: R-UNRANKED-05 (new), R-UNRANKED-02 and R-POOL-ROLLING-01 amended. Branch `feat/unranked-own-pool`.

Before: an Unranked table preferred Unranked runs client-side, but a Ranked table could seat a trial run, and trial runs
took places in the per-set rolling window of 500 (and in the strength percentiles) like any Ranked run.

## Scope change mid-build: Unranked is OFF for now

Owner, same day: "let's actually leave unranked out for now - just grey it out. keep the game ranked only as i iron out
some of these details. make sure ranked only ever gets served ranked boards", then "it's ok to build up unranked
correctly, but don't turn it on yet". So everything below ships, behind ONE switch:

- `UNRANKED_OPEN = false` (`sim/lobby/unranked.ts`). PartyHome's `lockReason` locks the Unranked tab (the existing locked
  tab look, reason "Unranked is coming soon." on hover, no native tooltip), its START case is off, and `startUnranked` /
  `startUnrankedThroughGate` refuse. The trial data stays `enabled: true` (the Unranked panel would show it once open).
- Copy that promised Unranked: the 2026-12-02 patch note now says Unranked is coming soon; the Aether Cup note and
  `CUP_RULE_TIP` say Ranked games (the tip reads the switch). New patch line: Ranked only faces Ranked-recorded opponents.
- R-UNRANKED-01/-02 and R-CUP-01 currentBehaviour say "off for now"; R-UNRANKED-05 holds regardless of the switch.
- To open Unranked: flip `UNRANKED_OPEN`, update the patch notes and the R-UNRANKED / R-CUP-01 notes, apply the SQL first.

## What was built

- **Client seat rule** (`sim/lobby/unranked.ts`): `seatQueuePriority` / `seatableByQueue` replace `unrankedSeatPriority`.
  A Ranked table (also Practice, the opponents-first table) drops every run whose boards say `queue: 'unranked'`. A trial
  table seats its own trial first, then Ranked runs, and never another trial's run. Applied once in `seatRunLobby` after
  the seeded shuffle, so a pool with no Unranked run is seated exactly as before (tested). Ranked Duos' solo rows skip a
  run whose first board is Unranked (`rankedDuosSeat.ts`), for the window before the SQL is applied.
- **Server lanes** (`supabase/migrations/2026-12-13-unranked-own-pool.sql`, NOT applied): the unused `pool_runs.pool_id`
  hook becomes the lane (`main`, or `unranked:<trialId>` from the board snapshot via `pool_lane_of`), written by
  `pool_runs_upsert_from` and back-filled. The window (`pool_live_refresh`) is per (set, lane). The draw
  (`pool_runs_sample` / `pool_runs__pick`, same 13-argument signatures) reads `r.pool_id = coalesce(p_pool, 'main')`: no
  client or Worker sends `p_pool` today, so every existing caller gets the Ranked lane only, with no client release. A
  trial lane always takes the whole-shuffle branch (a handful of runs spread over a large id span would starve the
  rejection sampler). The strength population (`pool_strength_entries`) is the Ranked lane only, so trial boards (Tier 7,
  +10 Armor) never move a Ranked percentile; trial runs keep their absolute round scores (R-LOBBY-23).
- **Hub port** (`workers/versus/src/core/poolPick.ts`): the same two changes; `sessionCf.db.test.ts` gains a lane parity
  test (null / main / two trials / unknown lane, with and without a band, both branches).
- **Trial pool fetch** (`ui/opponentPool/trialPool.ts`, `remoteBoards.ts ensureTrialPool`): `fetchPoolRuns` takes `pool`
  (sends `p_pool`, no fallback listing for a lane). `startUnranked` starts the fetch while the hero picker is open;
  `HeroLaunchCurtain` awaits it (one attempt, 8 s) after the pool gate. Fresh for 10 minutes per trial; never rejects.
  Runs are checked whole and stamped by the loader's shared `stampPoolRun`.

## Choices (flag to owner)

- **Fallback order**: same trial, then Ranked; other trials are never seated. "Their own pool" plus another trial's bent
  rules (a different rift) read as unfair boards, and a trial is one set + one rift.
- **Trial runs have no percentile strength** (run strength is ranked among Ranked runs only). Under a medal band they are
  judged by Mid Game / Final Board Strength; a trial run without round scores is out of banded tables (Platinum+ unbanded
  tables still seat it). The trial fetch itself sends no band (the lane is small; seat selection applies the band).
- **Same 500 limit per lane**; one number (`pool_live_limit()`).

## Apply order (owner)

1. Deploy the hub (`workers/versus`) with this PR's `poolPick.ts`.
2. `2026-12-11-round-score-bands.sql` (through its backfill file) if not yet applied.
3. `2026-12-12-unranked-queue.sql` (no hard dependency; recommended first).
4. `2026-12-13-unranked-own-pool.sql`. Independent of the Aether Cup files.

Egress: Ranked unchanged (same 150-run draw). Unranked adds one trial-lane sample per trial start (at most 150 runs,
per-run cache applies).
