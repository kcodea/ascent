# Medal rank — the store slice the post-game screen reads

Branch `feat/rank-rules-server` owns the **rules + server + submission** half of the medal ladder. This file is
the contract the presentation half (post-game screen, Title, Rankings, Career) wires against. Nothing here
computes a rank locally: the server's `settle_rank` transaction is the only authority and the client mirrors it.

## Rules + types (`@game/sim`, `packages/sim/src/rank.ts`)

```ts
import {
  RANK_RULES, DUOS_RANK_RULES, RANK_SEASON, RANK_MEDALS, // config: 4 divisions × 250 MMR per medal, placementAwardsByMedal
  rankLabel, medalOf, divisionTierOf, rankScalar,        // "Gold II", 'Gold', 2 (II), 250*division+points (= the MMR)
  positionFromMmr, placementAwardsAt, compareRank, rankRulesFor,
  resolveRank, settleRank,                               // the pure resolver (for previews / fixtures — never as authority)
  type RankPosition, type RankedProfile, type RankResult,
} from '@game/sim';
```

**The MMR ladder** (owner 2026-11-28, rules version 2; replaced the 2026-09-20 gate ladder):

- 24 divisions, index `0` = Bronze I … `23` = Ascendant IV; order within a medal is **I → II → III → IV** (the
  numerals ascend as you rank up). Each division is **250 MMR**, so each medal is **1000 MMR** (Bronze 0–999 …
  Ascendant 5000+). A position's MMR is `rankScalar(pos)` = `250 × divisionIndex + points`; Ascendant IV is uncapped.
- The award is the placement's entry in the table for the medal the game **started** in
  (`placementAwardsAt(result.before)`): Bronze +100 … −60, Silver +90 … −70, Gold +80 … −80, Platinum +70 … −90,
  Diamond +60 … −100, Ascendant +50 … −110. Ranked Duos uses `DUOS_RANK_RULES` (four team places, the solo table
  averaged in pairs).
- **No promotion games, no demotion games, no landing cushion, no lobby-strength bonus.** Crossing a 250 line moves the
  division at once, either way; `result.promoted` / `result.demoted` mean "crossed a division line". The only floor
  is 0 at Bronze I (`cappedPoints` = the part of a loss it absorbed). No game can move more than one division (the
  largest award is under 250).
- `RankResult` keeps the retired gate fields (`wasPromotionGame`, `promotionKind`, `requiredFinish`,
  `promotionUnlocked`, `wasDemotionGame`, `demotionUnlocked`) and `strengthBonus` for compatibility; under rules
  version 2 they are always false / null / 0, so every gate path in the presentation (the gate line, the gold / red
  lock, the gate beat) is dead-safe and never shows. `appliedDelta` is what actually moved; the screen's `deltaText`
  prints the table award (`baseDelta`).
- Stored history was converted to the new coordinates by migration; a v1 profile cached on a device is converted on
  read (`parseRankedProfile`). Read any stored result's numbers with `rankRulesFor(result.rulesVersion)`.
- `rankLabel` is the ONE index→label mapping; do not hand-roll medal names anywhere else.

**The post-game sequence** (`rankSequence.ts` plans it, `rankTimeline.ts` plays it): a plain gain / loss is one bar
travel inside the division. A crossing promotion fills the bar to the END of the old division, plays the `rank-up`
transition (medal fanfare when the medal changes), then fills the new division from 0 to the landed points. A crossing
demotion is the mirror: drain to 0, the `down-rank` transition, then drain the division below from full to the landed
points. Landing in Ascendant IV switches straight to the uncapped MMR counter.

## Store slice (`useGame`)

```ts
profile.rank: RankedProfile            // authoritative mirror: seasonId, rulesVersion, revision, position, highest
profile.rank.position.demotionReady    // RETIRED with the gates: always false on the MMR ladder
profile.rating: number                 // = rankScalar(profile.rank.position), the MMR (250 × division + points)
rankRunId: string | null               // the ranked identity of the run the slice describes (null before any finish)
rankResult: RankResult | null          // the SERVER-confirmed result of that run; null until 'confirmed'
rankSubmission: 'pending' | 'confirmed' | 'retryable' | 'unrated' | 'rejected'
rankSubmissionError: string | null     // short code behind retryable / rejected / unrated (e.g. 'timeout', 'unsupported_rules', 'no_account')
retryRankSubmission(): void            // re-send a 'retryable' (or still 'pending') result now
lastRating: RatingChange | null        // LEGACY projection of rankResult (scalar before/after + appliedDelta) — the old EndScreen still reads it
```

State machine for the run that just finished (`rankRunId` set):

| `rankSubmission` | when                                                                 | screen shows (blueprint §7)                    |
| ---------------- | -------------------------------------------------------------------- | ---------------------------------------------- |
| `pending`        | request persisted + in flight                                        | placement + current crest, "Updating rank…"    |
| `confirmed`      | server answered; `rankResult` set; `profile.rank` adopted            | animate `rankResult` once per `rankRunId`      |
| `retryable`      | offline / timeout / 5xx / 429 / no session yet; request kept on disk | "Rank update pending", Retry + Continue        |
| `unrated`        | practice / tutorial / sandbox / no backend / no account at finish    | "Unrated", no movement                         |
| `rejected`       | server refused permanently (bad input, unsupported season/rules)     | truthful error + `rankSubmissionError`         |

Rules of the road for the screen:

- Key your "celebration consumed" marker on `rankRunId` (persist it yourself if you need it across reload).
  Remounting, Rewatch, a reload, or a duplicate server answer must not replay the animation.
- Never call the resolver as a mutation. `resolveRank` / `settleRank` are for fixture previews only.
- The slice RESETS at every run start (`rankRunId` null, `rankSubmission` `'unrated'`, `rankResult` null) —
  ranked, practice, tutorial or sandbox — so a stale result can never be shown against the wrong run.
- `profile.rank` may update WITHOUT `rankResult` changing (a late older result from the queue; a boot sync).
  Read `rankResult` for the animation, `profile.rank` for the current standing.
- Reload with a pending result: the queue resubmits on boot; `rankSubmission` starts `'unrated'` with
  `rankRunId` null on a fresh boot, so a screen that needs to resume "pending" across reload should persist
  the run id and read `pendingRankFor(runId)` from `packages/ui/src/rank/rankSubmission.ts`.

## Leaderboard rows (`fetchTopPlayers`)

`PlayerRow.rank?: RankedProfile` is present when the backend has the rank columns (post-migration); rows are
already ordered division-desc, points-desc, games-desc. Fall back to the scalar `rating` when `rank` is absent.

## What never submits

Practice, tutorial, sandbox, and non-lobby modes: the run-end block in `store.ts` only calls
`beginRankSubmission` for `mode === 'lobby'` runs that carry a placement.
